import { hashToken, newId, randomToken } from "@/server/crypto";
import type { D1Database, D1Statement } from "@/server/db";
import {
  TABLES,
  checkField,
  isCountryCode,
  isIsoDate,
  isRowId,
  type EntityType,
  type LinkRole,
  type Member,
  type MemberChange,
  type MyTripPrefs,
  type Op,
  type TripRole,
  type TripStateResponse,
} from "@/lib/model";

export class TripError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

const ROLE_RANK: Record<TripRole, number> = { viewer: 0, editor: 1, owner: 2 };
export const MAX_OPS = 200;
export const DEFAULT_WALK_LIMIT_KM = 1.2;

// ---------- membership ----------

export async function roleIn(
  db: D1Database,
  tripId: string,
  userId: string,
): Promise<TripRole | null> {
  if (!isRowId(tripId)) return null;
  const row = await db
    .prepare(
      `SELECT m.role FROM trip_member m JOIN trip t ON t.id = m.trip_id
       WHERE m.trip_id = ? AND m.user_id = ? AND t.deleted_at IS NULL`,
    )
    .bind(tripId, userId)
    .first<{ role: TripRole }>();
  return row?.role ?? null;
}

/** The caller's role, or a 404 that doesn't reveal whether the trip exists. */
export async function requireRole(
  db: D1Database,
  tripId: string,
  userId: string,
  needed: TripRole,
): Promise<TripRole> {
  const role = await roleIn(db, tripId, userId);
  if (!role) throw new TripError(404, "trip-not-found");
  if (ROLE_RANK[role] < ROLE_RANK[needed]) throw new TripError(403, "not-allowed");
  return role;
}

/**
 * The main admin of trip `t`, in SQL: whoever made the trip while they are an admin, and otherwise
 * the admin who has been in the group longest. `trip.created_by` then moves on to that person
 * (`settleAdmins`), so that making more admins never changes who it is.
 */
export const MAIN_ADMIN = `COALESCE(
  (SELECT a.user_id FROM trip_member a
   WHERE a.trip_id = t.id AND a.user_id = t.created_by AND a.role = 'owner'),
  (SELECT a.user_id FROM trip_member a
   WHERE a.trip_id = t.id AND a.role = 'owner' ORDER BY a.joined_at, a.user_id LIMIT 1))`;

async function isMainAdmin(db: D1Database, tripId: string, userId: string): Promise<boolean> {
  const row = await db
    .prepare(`SELECT ${MAIN_ADMIN} AS id FROM trip t WHERE t.id = ?`)
    .bind(tripId)
    .first<{ id: string | null }>();
  return row?.id === userId;
}

/**
 * For the end of a batch that takes an admin away: somebody always runs the trip. Without any
 * admin left the longest-standing editor becomes one (or viewer, when nobody can edit), and
 * whoever is the main admin now is written down.
 */
function settleAdmins(db: D1Database, tripId: string): D1Statement[] {
  return [
    db
      .prepare(
        `UPDATE trip_member SET role = 'owner'
         WHERE trip_id = ? AND user_id =
             (SELECT user_id FROM trip_member WHERE trip_id = ?
              ORDER BY role = 'editor' DESC, joined_at, user_id LIMIT 1)
           AND NOT EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ? AND role = 'owner')`,
      )
      .bind(tripId, tripId, tripId),
    keepMainAdmin(db, tripId),
  ];
}

/** Writes down who the main admin is, before another admin could be taken for them. */
function keepMainAdmin(db: D1Database, tripId: string): D1Statement {
  return db
    .prepare(`UPDATE trip AS t SET created_by = COALESCE(${MAIN_ADMIN}, created_by) WHERE t.id = ?`)
    .bind(tripId);
}

// ---------- row mapping ----------

const BOOL_COLUMNS = new Set(["deleted", "done", "visited", "coordinates_approximate"]);

function camel(column: string): string {
  return column.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

/** A database row as the client sees it (camelCase, booleans, parsed JSON). */
export function rowToEntity(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [column, value] of Object.entries(row)) {
    if (column === "trip_id") continue;
    if (BOOL_COLUMNS.has(column)) out[camel(column)] = value === 1 || value === true;
    else if (column === "currencies") out["currencies"] = parseCurrencies(value);
    else if (column === "branches") {
      try {
        out["branches"] = typeof value === "string" ? JSON.parse(value) : [];
      } catch {
        out["branches"] = [];
      }
    } else if (column === "travel") {
      try {
        out["travel"] = typeof value === "string" ? JSON.parse(value) : null;
      } catch {
        out["travel"] = null;
      }
    } else out[camel(column)] = value;
  }
  return out;
}

function parseCurrencies(value: unknown): Record<string, string> {
  if (typeof value !== "string") return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function sqlValue(value: unknown): unknown {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  return value;
}

// ---------- state ----------

const VERSION_OF = (tripId: string) => ["(SELECT version FROM trip WHERE id = ?)", tripId] as const;

export async function tripState(
  db: D1Database,
  tripId: string,
  userId: string,
  since: number,
): Promise<TripStateResponse> {
  const role = await requireRole(db, tripId, userId, "viewer");
  const trip = await db
    .prepare(
      `SELECT id, title, start_date, end_date, travellers, currency, currencies, version, updated_at,
         updated_by
       FROM trip WHERE id = ?`,
    )
    .bind(tripId)
    .first<Record<string, unknown>>();
  if (!trip) throw new TripError(404, "trip-not-found");
  const version = trip["version"] as number;
  if (since > 0 && since === version) return { version, unchanged: true };

  const liveOnly = since <= 0 ? " AND deleted = 0" : "";
  const rows: NonNullable<TripStateResponse["rows"]> = {};
  const entityTypes = Object.keys(TABLES) as EntityType[];
  const statements = entityTypes.map((type) => {
    const table = TABLES[type].table;
    const personal =
      type === "checklist" ? " AND (owner_user_id IS NULL OR owner_user_id = ?)" : "";
    const statement = db.prepare(
      `SELECT * FROM ${table} WHERE trip_id = ? AND version > ?${liveOnly}${personal}`,
    );
    return type === "checklist"
      ? statement.bind(tripId, since, userId)
      : statement.bind(tripId, since);
  });
  const results = (await db.batch(statements)) as { results?: Record<string, unknown>[] }[];
  entityTypes.forEach((type, index) => {
    const list = (results[index]?.results ?? []).map(rowToEntity);
    if (list.length) (rows as Record<string, unknown[]>)[type] = list;
  });

  return {
    version,
    trip: rowToEntity(trip) as unknown as NonNullable<TripStateResponse["trip"]>,
    myRole: role,
    members: await listMembers(db, tripId),
    viewLinkOn: await viewLinkOn(db, tripId),
    prefs: await myPrefs(db, tripId, userId),
    rows,
  };
}

/** Whether people outside the group can look: a view-only link of the trip works. */
async function viewLinkOn(db: D1Database, tripId: string): Promise<boolean> {
  const row = await db
    .prepare(
      "SELECT 1 FROM invite_link WHERE trip_id = ? AND role = 'viewer' AND revoked_at IS NULL LIMIT 1",
    )
    .bind(tripId)
    .first();
  return row !== null;
}

export async function listMembers(db: D1Database, tripId: string): Promise<Member[]> {
  const { results } = await db
    .prepare(
      `SELECT m.user_id, u.name, u.avatar_url, m.role, m.joined_at, m.last_active_at,
              m.user_id = ${MAIN_ADMIN} AS main_admin
       FROM trip_member m JOIN user u ON u.id = m.user_id JOIN trip t ON t.id = m.trip_id
       WHERE m.trip_id = ? ORDER BY m.joined_at`,
    )
    .bind(tripId)
    .all<{
      user_id: string;
      name: string;
      avatar_url: string | null;
      role: TripRole;
      joined_at: number;
      last_active_at: number | null;
      main_admin: number;
    }>();
  return results.map((r) => ({
    userId: r.user_id,
    name: r.name,
    avatarUrl: r.avatar_url,
    role: r.role,
    ...(r.main_admin ? { mainAdmin: true } : {}),
    joinedAt: r.joined_at,
    lastActiveAt: r.last_active_at,
  }));
}

export async function myPrefs(
  db: D1Database,
  tripId: string,
  userId: string,
): Promise<MyTripPrefs> {
  const row = await db
    .prepare("SELECT starred, walk_limit_km FROM member_pref WHERE trip_id = ? AND user_id = ?")
    .bind(tripId, userId)
    .first<{ starred: string; walk_limit_km: number }>();
  let starred: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row?.starred ?? "[]");
    if (Array.isArray(parsed)) starred = parsed.filter(isRowId);
  } catch {
    // keep empty
  }
  return { starred, walkLimitKm: row?.walk_limit_km ?? DEFAULT_WALK_LIMIT_KM };
}

export async function saveMyPrefs(
  db: D1Database,
  tripId: string,
  userId: string,
  body: Record<string, unknown>,
): Promise<MyTripPrefs> {
  await requireRole(db, tripId, userId, "viewer");
  const current = await myPrefs(db, tripId, userId);
  const next = { ...current };
  if (body["starred"] !== undefined) {
    if (!Array.isArray(body["starred"]) || body["starred"].length > 2000) {
      throw new TripError(400, "bad-starred");
    }
    next.starred = [...new Set(body["starred"].filter(isRowId))];
  }
  if (body["walkLimitKm"] !== undefined) {
    const km = body["walkLimitKm"];
    if (typeof km !== "number" || !Number.isFinite(km)) throw new TripError(400, "bad-walk-limit");
    next.walkLimitKm = Math.min(5, Math.max(0.3, Math.round(km * 10) / 10));
  }
  await db
    .prepare(
      `INSERT INTO member_pref (trip_id, user_id, starred, walk_limit_km) VALUES (?, ?, ?, ?)
       ON CONFLICT (trip_id, user_id) DO UPDATE SET starred = excluded.starred,
         walk_limit_km = excluded.walk_limit_km`,
    )
    .bind(tripId, userId, JSON.stringify(next.starred), next.walkLimitKm)
    .run();
  return next;
}

// ---------- applying changes ----------

interface Existing {
  id: string;
  trip_id: string;
  owner_user_id?: string | null;
  user_id?: string;
  stop_id?: string | null;
  place_id?: string | null;
}

function cleanFields(type: EntityType, fields: Record<string, unknown>): Record<string, unknown> {
  const rule = TABLES[type];
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    const fieldRule = rule.fields[key];
    if (!fieldRule) throw new TripError(400, `unknown-field:${type}.${key}`);
    const checked = checkField(fieldRule, value);
    if (!checked.ok) throw new TripError(400, `bad-field:${type}.${key}`);
    out[key] = checked.value;
  }
  return out;
}

function tripFields(fields: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (key === "title") {
      if (typeof value !== "string" || !value.trim() || value.trim().length > 120) {
        throw new TripError(400, "bad-field:trip.title");
      }
      out["title"] = value.trim();
    } else if (key === "startDate" || key === "endDate") {
      if (value !== null && !isIsoDate(value)) throw new TripError(400, `bad-field:trip.${key}`);
      out[key === "startDate" ? "start_date" : "end_date"] = value;
    } else if (key === "travellers") {
      if (
        value !== null &&
        !(Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 99)
      ) {
        throw new TripError(400, "bad-field:trip.travellers");
      }
      out["travellers"] = value;
    } else if (key === "currency") {
      // The old single trip currency. Still accepted from phones running an older version.
      if (value !== null && !(typeof value === "string" && /^[A-Z]{3}$/.test(value))) {
        throw new TripError(400, "bad-field:trip.currency");
      }
      out["currency"] = value;
    } else if (key === "currencies") {
      out["currencies"] = value === null ? null : JSON.stringify(checkCurrencies(value));
    } else {
      throw new TripError(400, `unknown-field:trip.${key}`);
    }
  }
  return out;
}

/**
 * Currencies are merged country by country, so two people choosing money for different
 * countries at the same time both keep their choice.
 */
function tripAssignment(column: string): string {
  return column === "currencies"
    ? "currencies = CASE WHEN ? IS NULL THEN NULL ELSE json_patch(COALESCE(currencies, '{}'), ?) END"
    : `${column} = ?`;
}

/** {"JP": "JPY", ...}: country codes to ISO 4217 codes, at most one per country. */
function checkCurrencies(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TripError(400, "bad-field:trip.currencies");
  }
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length > 30) throw new TripError(400, "bad-field:trip.currencies");
  for (const [country, code] of entries) {
    if (!isCountryCode(country) || typeof code !== "string" || !/^[A-Z]{3}$/.test(code)) {
      throw new TripError(400, "bad-field:trip.currencies");
    }
  }
  return Object.fromEntries(entries) as Record<string, string>;
}

function isDailyLimit(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /exceed/i.test(message) && /limit/i.test(message);
}

export { isDailyLimit };

/**
 * Applies a list of changes in one transaction and moves the trip's version on by one.
 * The last change to reach the server wins per field; different rows never overwrite each other.
 */
export async function applyOps(
  db: D1Database,
  photosDb: D1Database | undefined,
  tripId: string,
  userId: string,
  ops: unknown,
): Promise<{ version: number }> {
  if (!Array.isArray(ops) || ops.length === 0) throw new TripError(400, "no-ops");
  if (ops.length > MAX_OPS) throw new TripError(413, "too-many-ops");
  const role = await requireRole(db, tripId, userId, "viewer");
  const canEdit = ROLE_RANK[role] >= ROLE_RANK.editor;
  const now = Date.now();

  // Look up which rows already exist (and who owns personal ones) in one round trip.
  const parsed = ops.map((raw) => parseOp(raw));
  const idsByType = new Map<EntityType, string[]>();
  for (const op of parsed) {
    if (op.op === "trip") continue;
    idsByType.set(op.type, [...(idsByType.get(op.type) ?? []), op.id]);
  }
  const existing = new Map<string, Existing>();
  for (const [type, ids] of idsByType) {
    const unique = [...new Set(ids)];
    for (let i = 0; i < unique.length; i += 90) {
      const chunk = unique.slice(i, i + 90);
      const extra =
        type === "checklist"
          ? ", owner_user_id"
          : type === "comment"
            ? ", user_id, stop_id, place_id"
            : "";
      const { results } = await db
        .prepare(
          `SELECT id, trip_id${extra} FROM ${TABLES[type].table} WHERE id IN (${chunk.map(() => "?").join(",")})`,
        )
        .bind(...chunk)
        .all<Existing>();
      for (const row of results) existing.set(`${type}:${row.id}`, row);
    }
  }

  const statements: D1Statement[] = [
    db
      .prepare("UPDATE trip SET version = version + 1, updated_at = ? WHERE id = ?")
      .bind(now, tripId),
    db
      .prepare("UPDATE trip_member SET last_active_at = ? WHERE trip_id = ? AND user_id = ?")
      .bind(now, tripId, userId),
  ];
  const [versionSql, versionArg] = VERSION_OF(tripId);
  const photoBlobsToDelete: string[] = [];

  for (const op of parsed) {
    if (op.op === "trip") {
      if (!canEdit) throw new TripError(403, "not-allowed");
      const fields = tripFields(op.fields);
      const columns = Object.keys(fields);
      if (!columns.length) continue;
      statements.push(
        db
          .prepare(
            `UPDATE trip SET ${columns.map(tripAssignment).join(", ")}, updated_by = ? WHERE id = ?`,
          )
          .bind(
            ...columns.flatMap((c) => (c === "currencies" ? [fields[c], fields[c]] : [fields[c]])),
            userId,
            tripId,
          ),
      );
      continue;
    }

    const rule = TABLES[op.type];
    const found = existing.get(`${op.type}:${op.id}`);
    if (found && found.trip_id !== tripId) throw new TripError(409, "id-taken");

    // Who may touch what.
    if (op.type === "comment") {
      if (found && found.user_id !== userId && !(op.op === "del" && role === "owner")) {
        throw new TripError(403, "not-your-comment");
      }
    } else if (op.type === "checklist") {
      const personal = found
        ? found.owner_user_id != null
        : op.op === "put" && op.fields["personal"] === true;
      if (found && personal && found.owner_user_id !== userId)
        throw new TripError(403, "not-yours");
      if (!personal && !canEdit) throw new TripError(403, "not-allowed");
      // A phone that lost the answer sends a new line again, "personal" and all. Saying the same
      // thing twice is fine: refusing it would drop everything else in that batch.
      if (
        op.op === "put" &&
        found &&
        "personal" in op.fields &&
        (op.fields["personal"] === true) !== personal
      ) {
        throw new TripError(400, "cannot-change-personal");
      }
    } else if (!canEdit) {
      throw new TripError(403, "not-allowed");
    }
    if (op.type === "photo" && op.op === "put" && !found)
      throw new TripError(404, "photo-not-found");

    if (op.op === "del") {
      if (!found) continue;
      statements.push(
        db
          .prepare(
            `UPDATE ${rule.table} SET deleted = 1, version = ${versionSql}, updated_at = ?, updated_by = ?
             WHERE id = ? AND trip_id = ?`,
          )
          .bind(versionArg, now, userId, op.id, tripId),
      );
      // Stops of a removed day or place go with it.
      if (op.type === "day" || op.type === "place") {
        const column = op.type === "day" ? "day_id" : "place_id";
        statements.push(
          db
            .prepare(
              `UPDATE stop SET deleted = 1, version = ${versionSql}, updated_at = ?, updated_by = ?
               WHERE ${column} = ? AND trip_id = ? AND deleted = 0`,
            )
            .bind(versionArg, now, userId, op.id, tripId),
        );
      }
      if (op.type === "photo") photoBlobsToDelete.push(op.id);
      continue;
    }

    const fields = cleanFields(op.type, op.fields);
    if (op.type === "checklist" && "personal" in fields) {
      fields["personal"] = fields["personal"] === true ? userId : null;
    }
    // Sending a new comment again is fine here too; moving one isn't.
    if (
      op.type === "comment" &&
      found &&
      (("stopId" in fields && (fields["stopId"] ?? null) !== (found.stop_id ?? null)) ||
        ("placeId" in fields && (fields["placeId"] ?? null) !== (found.place_id ?? null)))
    ) {
      throw new TripError(400, "cannot-move-comment");
    }

    if (found) {
      const keys = Object.keys(fields);
      statements.push(
        db
          .prepare(
            `UPDATE ${rule.table} SET ${keys
              .map((k) => `${rule.fields[k]!.column} = ?`)
              .join(
                ", ",
              )}${keys.length ? ", " : ""}deleted = 0, version = ${versionSql}, updated_at = ?, updated_by = ?
             WHERE id = ? AND trip_id = ?`,
          )
          .bind(...keys.map((k) => sqlValue(fields[k])), versionArg, now, userId, op.id, tripId),
      );
    } else {
      for (const key of rule.required) {
        if (fields[key] === undefined || fields[key] === null) {
          throw new TripError(400, `missing-field:${op.type}.${key}`);
        }
      }
      const columns = Object.keys(fields).map((k) => rule.fields[k]!.column);
      const values = Object.keys(fields).map((k) => sqlValue(fields[k]));
      if (op.type === "comment") {
        columns.push("user_id", "created_at");
        values.push(userId, now);
      }
      if (op.type === "place") {
        columns.push("added_by");
        values.push(userId);
        if (!("branches" in fields)) {
          columns.push("branches");
          values.push("[]");
        }
      }
      statements.push(
        db
          .prepare(
            `INSERT INTO ${rule.table} (id, trip_id, ${columns.join(", ")}${columns.length ? ", " : ""}version, updated_at, updated_by)
             VALUES (?, ?, ${values.map(() => "?").join(", ")}${values.length ? ", " : ""}${versionSql}, ?, ?)`,
          )
          .bind(op.id, tripId, ...values, versionArg, now, userId),
      );
      existing.set(`${op.type}:${op.id}`, {
        id: op.id,
        trip_id: tripId,
        owner_user_id: (fields["personal"] as string | null | undefined) ?? null,
        user_id: userId,
        stop_id: (fields["stopId"] as string | null | undefined) ?? null,
        place_id: (fields["placeId"] as string | null | undefined) ?? null,
      });
    }
  }

  await db.batch(statements);
  if (photosDb && photoBlobsToDelete.length) {
    await photosDb
      .prepare(
        `DELETE FROM photo_blob WHERE trip_id = ? AND id IN (${photoBlobsToDelete.map(() => "?").join(",")})`,
      )
      .bind(tripId, ...photoBlobsToDelete)
      .run();
  }
  const row = await db
    .prepare("SELECT version FROM trip WHERE id = ?")
    .bind(tripId)
    .first<{ version: number }>();
  return { version: row?.version ?? 0 };
}

const ENTITY_TYPES = Object.keys(TABLES) as EntityType[];

function parseOp(raw: unknown): Op {
  if (!raw || typeof raw !== "object") throw new TripError(400, "bad-op");
  const op = raw as Record<string, unknown>;
  if (op["op"] === "trip") {
    if (!op["fields"] || typeof op["fields"] !== "object") throw new TripError(400, "bad-op");
    return { op: "trip", fields: op["fields"] as Record<string, unknown> };
  }
  if (!ENTITY_TYPES.includes(op["type"] as EntityType) || !isRowId(op["id"])) {
    throw new TripError(400, "bad-op");
  }
  if (op["op"] === "del") return { op: "del", type: op["type"] as EntityType, id: op["id"] };
  if (op["op"] === "put" && op["fields"] && typeof op["fields"] === "object") {
    return {
      op: "put",
      type: op["type"] as EntityType,
      id: op["id"],
      fields: op["fields"] as Record<string, unknown>,
    };
  }
  throw new TripError(400, "bad-op");
}

// ---------- creating trips ----------

export interface TripBundle {
  title: string;
  startDate?: string | null;
  endDate?: string | null;
  travellers?: number | null;
  currency?: string | null;
  currencies?: Record<string, string> | null;
  destinations: Record<string, unknown>[];
  days?: Record<string, unknown>[];
  places?: Record<string, unknown>[];
  stops?: Record<string, unknown>[];
  checklist?: Record<string, unknown>[];
}

const BUNDLE_LIMITS = { destinations: 20, days: 120, places: 1000, stops: 3000, checklist: 500 };

function insertRow(
  db: D1Database,
  type: EntityType,
  tripId: string,
  raw: Record<string, unknown>,
  userId: string,
  now: number,
): D1Statement {
  const { id, ...rest } = raw;
  if (!isRowId(id)) throw new TripError(400, `bad-id:${type}`);
  const rule = TABLES[type];
  const fields = cleanFields(type, rest);
  for (const key of rule.required) {
    if (fields[key] === undefined || fields[key] === null) {
      throw new TripError(400, `missing-field:${type}.${key}`);
    }
  }
  if (type === "checklist" && "personal" in fields) {
    fields["personal"] = fields["personal"] === true ? userId : null;
  }
  const columns = Object.keys(fields).map((k) => rule.fields[k]!.column);
  const values = Object.keys(fields).map((k) => sqlValue(fields[k]));
  if (type === "place") {
    columns.push("added_by");
    values.push(userId);
    if (!("branches" in fields)) {
      columns.push("branches");
      values.push("[]");
    }
  }
  return db
    .prepare(
      `INSERT INTO ${rule.table} (id, trip_id, ${columns.join(", ")}${columns.length ? ", " : ""}version, updated_at, updated_by)
       VALUES (?, ?, ${values.map(() => "?").join(", ")}${values.length ? ", " : ""}1, ?, ?)`,
    )
    .bind(id, tripId, ...values, now, userId);
}

/** Creates a trip owned by the caller from a bundle (new-trip wizard, imports and copies). */
export async function createTrip(
  db: D1Database,
  userId: string,
  body: unknown,
): Promise<{ id: string }> {
  if (!body || typeof body !== "object") throw new TripError(400, "bad-body");
  const bundle = body as TripBundle;
  const top = tripFields({
    title: bundle.title,
    startDate: bundle.startDate ?? null,
    endDate: bundle.endDate ?? null,
    travellers: bundle.travellers ?? null,
    currency: bundle.currency ?? null,
    currencies: bundle.currencies ?? null,
  });
  if (
    top["start_date"] &&
    top["end_date"] &&
    (top["end_date"] as string) < (top["start_date"] as string)
  ) {
    throw new TripError(400, "end-before-start");
  }
  if (!Array.isArray(bundle.destinations) || bundle.destinations.length === 0) {
    throw new TripError(400, "no-destination");
  }
  for (const destination of bundle.destinations) {
    if (!isCountryCode(destination["countryCode"])) throw new TripError(400, "bad-country");
  }
  for (const [key, limit] of Object.entries(BUNDLE_LIMITS)) {
    const list = (bundle as unknown as Record<string, unknown>)[key];
    if (list !== undefined && (!Array.isArray(list) || list.length > limit)) {
      throw new TripError(400, `bad-${key}`);
    }
  }

  const tripId = newId();
  const now = Date.now();
  const head: D1Statement[] = [
    db
      .prepare(
        `INSERT INTO trip (id, title, start_date, end_date, travellers, currency, currencies, created_by, created_at, updated_at, updated_by, version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      )
      .bind(
        tripId,
        top["title"],
        top["start_date"] ?? null,
        top["end_date"] ?? null,
        top["travellers"] ?? null,
        top["currency"] ?? null,
        top["currencies"] ?? null,
        userId,
        now,
        now,
        userId,
      ),
    db
      .prepare(
        "INSERT INTO trip_member (trip_id, user_id, role, joined_at, last_active_at) VALUES (?, ?, 'owner', ?, ?)",
      )
      .bind(tripId, userId, now, now),
  ];
  const rows: D1Statement[] = [];
  const add = (type: EntityType, list: Record<string, unknown>[] | undefined) => {
    for (const raw of list ?? []) rows.push(insertRow(db, type, tripId, raw, userId, now));
  };
  add("destination", bundle.destinations);
  add("day", bundle.days);
  add("place", bundle.places);
  add("stop", bundle.stops);
  add("checklist", bundle.checklist);

  await db.batch([...head, ...rows.slice(0, 60)]);
  try {
    for (let i = 60; i < rows.length; i += 80) await db.batch(rows.slice(i, i + 80));
  } catch (error) {
    // Don't leave half a trip behind.
    await db.prepare("DELETE FROM trip WHERE id = ?").bind(tripId).run();
    throw error;
  }
  return { id: tripId };
}

/** A member's own copy of a trip: plan, places and shared checklist, with fresh ids. */
export async function copyTrip(
  db: D1Database,
  tripId: string,
  userId: string,
): Promise<{ id: string }> {
  await requireRole(db, tripId, userId, "viewer");
  const state = await tripState(db, tripId, userId, 0);
  const fresh = new Map<string, string>();
  const remap = (old: unknown) => {
    if (typeof old !== "string") return old ?? null;
    if (!fresh.has(old)) fresh.set(old, newId());
    return fresh.get(old)!;
  };
  const pick = (type: EntityType, row: Record<string, unknown>) => {
    const out: Record<string, unknown> = { id: remap(row["id"]) };
    for (const key of Object.keys(TABLES[type].fields)) {
      if (row[key] !== undefined) out[key] = row[key];
    }
    return out;
  };
  const rows = state.rows ?? {};
  const trip = state.trip!;
  const bundle: TripBundle = {
    title: `Copy of ${trip.title}`.slice(0, 120),
    startDate: trip.startDate,
    endDate: trip.endDate,
    travellers: trip.travellers,
    currency: trip.currency,
    currencies: trip.currencies,
    destinations: (rows.destination ?? []).map((d) => pick("destination", d as never)),
    places: (rows.place ?? []).map((p) => ({
      ...pick("place", p as never),
      destinationId: remap(p.destinationId),
      visited: false,
    })),
    days: (rows.day ?? []).map((d) => ({
      ...pick("day", d as never),
      destinationId: d.destinationId ? remap(d.destinationId) : null,
      startPlaceId: d.startPlaceId ? remap(d.startPlaceId) : null,
    })),
    stops: (rows.stop ?? []).map((s) => ({
      ...pick("stop", s as never),
      dayId: remap(s.dayId),
      placeId: s.placeId ? remap(s.placeId) : null,
      done: false,
    })),
    checklist: (rows.checklist ?? [])
      .filter((c) => c.ownerUserId === null)
      .map((c) => ({ ...pick("checklist", c as never), done: false })),
  };
  return createTrip(db, userId, bundle);
}

// ---------- members ----------

/**
 * Turns off a trip's invite links, one kind or all of them, as part of a batch, and only when
 * `when` (SQL, with its values) is so by then. Whoever is removed, or may no longer edit, usually
 * still has the link they came with in a chat.
 */
function linksOff(
  db: D1Database,
  tripId: string,
  role: LinkRole | null,
  when = "1",
  ...values: string[]
) {
  return db
    .prepare(
      `UPDATE invite_link SET revoked_at = ?
       WHERE trip_id = ? AND revoked_at IS NULL ${role ? "AND role = ?" : ""} AND ${when}
       RETURNING token_hash`,
    )
    .bind(Date.now(), tripId, ...(role ? [role] : []), ...values);
}

/** The kinds of invite link that work now. */
async function linksOn(db: D1Database, tripId: string): Promise<LinkRole[]> {
  const { results } = await db
    .prepare(
      "SELECT DISTINCT role FROM invite_link WHERE trip_id = ? AND revoked_at IS NULL ORDER BY role",
    )
    .bind(tripId)
    .all<{ role: LinkRole }>();
  return results.map((row) => row.role);
}

/**
 * Changes what a person may do. Every admin decides who can edit; only the main admin decides who
 * is an admin, except that admins may step down themselves. Taking editing away also turns off the
 * edit link: opening it again would give it straight back.
 */
export async function setMemberRole(
  db: D1Database,
  tripId: string,
  adminId: string,
  memberId: string,
  role: unknown,
): Promise<MemberChange> {
  await requireRole(db, tripId, adminId, "owner");
  if (role !== "owner" && role !== "editor" && role !== "viewer")
    throw new TripError(400, "bad-role");
  const current = await roleIn(db, tripId, memberId);
  if (!current) throw new TripError(404, "member-not-found");
  if (current === role) return { linksOff: [] };
  if (memberId === adminId) {
    // Only ever down: somebody who is being dismissed can't undo that with a request of their own.
    if (role !== "editor") throw new TripError(403, "main-admin-only");
    await stepDown(db, tripId, adminId);
    return { linksOff: [] };
  }
  const aboutAdmins = current === "owner" || role === "owner";
  if (aboutAdmins && !(await isMainAdmin(db, tripId, adminId)))
    throw new TripError(403, "main-admin-only");
  const lowered = role === "viewer";
  const off = lowered ? (await linksOn(db, tripId)).filter((link) => link === "editor") : [];
  const [, changed] = (await db.batch([
    keepMainAdmin(db, tripId),
    db
      .prepare(
        // Whoever was made an admin a moment ago isn't lowered by somebody who may not do that.
        `UPDATE trip_member SET role = ? WHERE trip_id = ? AND user_id = ?
           ${aboutAdmins ? "" : "AND role != 'owner'"} AND ${IS_ADMIN} RETURNING user_id`,
      )
      .bind(role, tripId, memberId, tripId, adminId),
    ...(lowered
      ? [
          linksOff(
            db,
            tripId,
            "editor",
            "EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ? AND user_id = ? AND role = 'viewer')",
            tripId,
            memberId,
          ),
        ]
      : []),
    ...(current === "owner" ? settleAdmins(db, tripId) : []),
    newVersion(db, tripId),
  ])) as { results: unknown[] }[];
  if (!changed!.results.length) return overtaken(db, tripId, adminId, memberId);
  return { linksOff: off };
}

/** In SQL, binds the trip and the person asking: they are an admin at this very moment. */
const IS_ADMIN =
  "EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ? AND user_id = ? AND role = 'owner')";

/** Says why a change to a person was refused after all: something else changed while it was asked. */
async function overtaken(
  db: D1Database,
  tripId: string,
  adminId: string,
  memberId: string,
): Promise<never> {
  await requireRole(db, tripId, adminId, "owner");
  if (!(await roleIn(db, tripId, memberId))) throw new TripError(404, "member-not-found");
  throw new TripError(403, "main-admin-only");
}

/** Opens the file database, which can fail while the main one works. */
type OpenFiles = () => Promise<D1Database | undefined>;

/** Deletes saved arrival cards: the files first, so a card that is still there can be retried. */
async function deleteCards(
  db: D1Database,
  photosDb: D1Database | undefined,
  cards: { id: string }[],
) {
  if (!cards.length) return;
  const ids = JSON.stringify(cards.map((card) => card.id));
  for (const [files, table] of [[photosDb, "photo_blob"] as const, [db, "arrival_card"] as const])
    await files
      ?.prepare(`DELETE FROM ${table} WHERE id IN (SELECT value FROM json_each(?))`)
      .bind(ids)
      .run();
}

/**
 * Deletes the arrival cards of people who aren't on the card's trip anymore, on any trip, so
 * whatever the file database couldn't do the last time is done now. Never fails the request: the
 * person is off the trip already, and nobody sees a card that is still waiting for this.
 */
export async function clearLeftCards(db: D1Database, openFiles: OpenFiles) {
  try {
    const { results } = await db
      .prepare(
        `SELECT id FROM arrival_card c WHERE NOT EXISTS
           (SELECT 1 FROM trip_member m WHERE m.trip_id = c.trip_id AND m.user_id = c.user_id)`,
      )
      .all<{ id: string }>();
    if (results.length) await deleteCards(db, await openFiles(), results);
  } catch (error) {
    console.error("Deleting the arrival cards of people who left failed", error);
  }
}

/** In SQL, binds the trip and the person: somebody else on the trip is an admin too. */
const OTHER_ADMIN =
  "EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ? AND user_id != ? AND role = 'owner')";

/**
 * Makes an admin somebody who can edit, for as long as there is another admin: the last one has to
 * choose who that is first. Part of the change itself, so two who go at once can't both succeed.
 */
async function stepDown(db: D1Database, tripId: string, adminId: string) {
  await db.batch([
    db
      .prepare(
        `UPDATE trip_member SET role = 'editor'
         WHERE trip_id = ? AND user_id = ? AND role = 'owner' AND ${OTHER_ADMIN}`,
      )
      .bind(tripId, adminId, tripId, adminId),
    keepMainAdmin(db, tripId),
    newVersion(db, tripId),
  ]);
  if ((await roleIn(db, tripId, adminId)) === "owner") throw new TripError(400, "last-admin");
}

/**
 * Ends a membership, or says no and leaves everything as it was. It never takes the last admin: of
 * two who leave in the same moment, one stays. Whether the person goes is decided first, in one
 * step; only then do their saved arrival cards go. With `by`, an admin takes them off, who has to
 * be one still: all invite links are turned off too, and only the main admin can take an admin off.
 */
async function endMembership(
  db: D1Database,
  openFiles: OpenFiles,
  tripId: string,
  userId: string,
  by?: { adminId: string; isMain: boolean },
): Promise<boolean> {
  const gone = "NOT EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ? AND user_id = ?)";
  const may = by
    ? `${by.isMain ? "" : "role != 'owner' AND "}${IS_ADMIN}`
    : `(role != 'owner' OR ${OTHER_ADMIN})`;
  await db.batch([
    db
      .prepare(`DELETE FROM trip_member WHERE trip_id = ? AND user_id = ? AND ${may}`)
      .bind(tripId, userId, tripId, by?.adminId ?? userId),
    // Nobody else sees the cards from here on, even when deleting them has to wait.
    db
      .prepare(`UPDATE arrival_card SET shared = 0 WHERE trip_id = ? AND user_id = ? AND ${gone}`)
      .bind(tripId, userId, tripId, userId),
    ...(by
      ? [
          linksOff(
            db,
            tripId,
            null,
            `${gone} AND ${IS_ADMIN}`,
            ...[tripId, userId, tripId, by.adminId],
          ),
        ]
      : []),
    ...settleAdmins(db, tripId),
    newVersion(db, tripId),
  ]);
  if (await roleIn(db, tripId, userId)) return false;
  await clearLeftCards(db, openFiles);
  return true;
}

/**
 * Takes a person off the trip for good: they can't open it anymore, and all its invite links are
 * turned off with it, so an old one can't let them back in, with another account or without one.
 * Every admin may, but only the main admin can remove another admin.
 */
export async function removeMember(
  db: D1Database,
  openFiles: OpenFiles,
  tripId: string,
  adminId: string,
  memberId: string,
): Promise<MemberChange> {
  await requireRole(db, tripId, adminId, "owner");
  if (memberId === adminId) throw new TripError(400, "cannot-remove-yourself");
  const role = await roleIn(db, tripId, memberId);
  if (!role) throw new TripError(404, "member-not-found");
  const isMain = await isMainAdmin(db, tripId, adminId);
  if (role === "owner" && !isMain) throw new TripError(403, "main-admin-only");
  const off = await linksOn(db, tripId);
  if (!(await endMembership(db, openFiles, tripId, memberId, { adminId, isMain })))
    return overtaken(db, tripId, adminId, memberId);
  return { linksOff: off };
}

export async function leaveTrip(
  db: D1Database,
  openFiles: OpenFiles,
  tripId: string,
  userId: string,
) {
  await requireRole(db, tripId, userId, "viewer");
  if (!(await endMembership(db, openFiles, tripId, userId))) throw new TripError(400, "last-admin");
}

/** Deletes the trip and everything in it, photos included. Members lose it at their next sync. */
export async function deleteTrip(
  db: D1Database,
  photosDb: D1Database | undefined,
  tripId: string,
  adminId: string,
) {
  await requireRole(db, tripId, adminId, "owner");
  if (!(await isMainAdmin(db, tripId, adminId))) throw new TripError(403, "main-admin-only");
  await purgeTrip(db, photosDb, tripId);
}

const TRIP_CHILD_TABLES = [
  "stop",
  "day",
  "photo",
  "comment",
  "checklist_item",
  "place",
  "invite_link",
  "arrival_card",
  "member_pref",
  "trip_member",
  "trip_destination",
] as const;

async function purgeTrip(db: D1Database, photosDb: D1Database | undefined, tripId: string) {
  if (photosDb)
    await photosDb.prepare("DELETE FROM photo_blob WHERE trip_id = ?").bind(tripId).run();
  await db.batch([
    ...TRIP_CHILD_TABLES.map((table) =>
      db.prepare(`DELETE FROM ${table} WHERE trip_id = ?`).bind(tripId),
    ),
    db.prepare("DELETE FROM trip WHERE id = ?").bind(tripId),
  ]);
  // Once more for a file that was saved in between. The trip is gone, so this can't fail anymore.
  try {
    await photosDb?.prepare("DELETE FROM photo_blob WHERE trip_id = ?").bind(tripId).run();
  } catch (error) {
    console.error("Deleting the last files of a deleted trip failed", error);
  }
}

/**
 * Deletes an account. Trips the person was the only admin of go to another member (an editor
 * first, then the longest-standing viewer), or are deleted when nobody else is in them. Their
 * memberships, private checklist items, arrival cards, settings and sessions are removed, and the account row keeps only
 * an id with the name "Former member", so shared trips that mention them still load.
 * Comments and places they added to trips that live on stay with those trips.
 */
export async function deleteAccount(
  db: D1Database,
  photosDb: D1Database | undefined,
  userId: string,
) {
  // Before anything else: if the file database fails, the account is still there to try again.
  const { results: cards } = await db
    .prepare("SELECT id FROM arrival_card WHERE user_id = ?")
    .bind(userId)
    .all<{ id: string }>();
  await deleteCards(db, photosDb, cards);
  const { results: owned } = await db
    .prepare("SELECT trip_id FROM trip_member WHERE user_id = ? AND role = 'owner'")
    .bind(userId)
    .all<{ trip_id: string }>();
  for (const { trip_id: tripId } of owned) {
    // Alone on it: nobody joins between the question and the end of the trip.
    const alone = "NOT EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ? AND user_id != ?)";
    const { results: closed } = await linksOff(db, tripId, null, alone, tripId, userId).all<{
      token_hash: string;
    }>();
    const somebodyElse = await db
      .prepare(
        `SELECT 1 FROM trip_member m JOIN trip t ON t.id = m.trip_id
         WHERE m.trip_id = ? AND m.user_id != ? AND t.deleted_at IS NULL LIMIT 1`,
      )
      .bind(tripId, userId)
      .first();
    if (somebodyElse) continue;
    try {
      await purgeTrip(db, photosDb, tripId);
    } catch (error) {
      // The account and the trip are both still there, so its links work again.
      await db
        .prepare(
          `UPDATE invite_link SET revoked_at = NULL
           WHERE token_hash IN (SELECT value FROM json_each(?))`,
        )
        .bind(JSON.stringify(closed.map((link) => link.token_hash)))
        .run();
      throw error;
    }
  }

  const { results: memberOf } = await db
    .prepare("SELECT trip_id FROM trip_member WHERE user_id = ?")
    .bind(userId)
    .all<{ trip_id: string }>();
  await db.batch([
    db.prepare("DELETE FROM checklist_item WHERE owner_user_id = ?").bind(userId),
    // One that was saved since then. Its file goes with it below.
    db.prepare("UPDATE arrival_card SET shared = 0 WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM member_pref WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM trip_member WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM session WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM user_pref WHERE user_id = ?").bind(userId),
    db
      .prepare(
        `UPDATE user SET google_sub = NULL, email = NULL, name = 'Former member',
         avatar_url = NULL, updated_at = ? WHERE id = ?`,
      )
      .bind(Date.now(), userId),
    ...memberOf.flatMap(({ trip_id }) => [
      // On every trip: they may have become its admin a moment ago.
      ...settleAdmins(db, trip_id),
      // The others may have gone in the same moment. Nobody joins or views the trip after that.
      linksOff(
        db,
        trip_id,
        null,
        "NOT EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ?)",
        trip_id,
      ),
      newVersion(db, trip_id),
    ]),
  ]);

  // The account is gone, so nothing from here on can make this fail anymore.
  await clearLeftCards(db, async () => photosDb);
  try {
    const { results: empty } = await db
      .prepare(
        `SELECT value AS trip_id FROM json_each(?)
         WHERE NOT EXISTS (SELECT 1 FROM trip_member WHERE trip_id = value)`,
      )
      .bind(JSON.stringify(memberOf.map((m) => m.trip_id)))
      .all<{ trip_id: string }>();
    for (const { trip_id } of empty) await purgeTrip(db, photosDb, trip_id);
  } catch (error) {
    console.error("Deleting a trip nobody is on failed", error);
  }
}

/** Makes every device on the trip read what changed; for the same batch as the change itself. */
function newVersion(db: D1Database, tripId: string) {
  return db.prepare("UPDATE trip SET version = version + 1 WHERE id = ?").bind(tripId);
}

// ---------- invite links ----------

export async function listLinks(db: D1Database, tripId: string, adminId: string) {
  await requireRole(db, tripId, adminId, "owner");
  const { results } = await db
    .prepare(
      "SELECT role, created_at FROM invite_link WHERE trip_id = ? AND revoked_at IS NULL ORDER BY role",
    )
    .bind(tripId)
    .all<{ role: LinkRole; created_at: number }>();
  return results.map((r) => ({ role: r.role, createdAt: r.created_at }));
}

/**
 * A new link for the role; any earlier link for that role stops working. Only somebody who is still
 * an admin at that very moment gets one: an admin who is being removed can't keep a way back in.
 */
export async function createLink(
  db: D1Database,
  tripId: string,
  adminId: string,
  role: unknown,
): Promise<{ token: string; role: LinkRole }> {
  await requireRole(db, tripId, adminId, "owner");
  if (role !== "editor" && role !== "viewer") throw new TripError(400, "bad-role");
  const token = randomToken(32);
  const linkId = newId();
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO invite_link (id, trip_id, role, token_hash, created_by, created_at)
         SELECT ?, trip_id, ?, ?, user_id, ? FROM trip_member
         WHERE trip_id = ? AND user_id = ? AND role = 'owner'`,
      )
      .bind(linkId, role, await hashToken(token), now, tripId, adminId),
    db
      .prepare(
        `UPDATE invite_link SET revoked_at = ?
         WHERE trip_id = ? AND role = ? AND id != ? AND revoked_at IS NULL
           AND EXISTS (SELECT 1 FROM invite_link WHERE id = ?)`,
      )
      .bind(now, tripId, role, linkId, linkId),
    // Everyone on the trip is told whether people outside the group can look.
    ...(role === "viewer" ? [newVersion(db, tripId)] : []),
  ]);
  await requireRole(db, tripId, adminId, "owner");
  return { token, role };
}

export async function revokeLink(db: D1Database, tripId: string, adminId: string, role: unknown) {
  await requireRole(db, tripId, adminId, "owner");
  if (role !== "editor" && role !== "viewer") throw new TripError(400, "bad-role");
  await db.batch([
    linksOff(db, tripId, role),
    ...(role === "viewer" ? [newVersion(db, tripId)] : []),
  ]);
}

/** The working link behind a token, or null when it's unknown, turned off or its trip is gone. */
export async function findInvite(db: D1Database, token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  return db
    .prepare(
      `SELECT l.trip_id, l.role, l.created_by, t.title, t.start_date, t.end_date
       FROM invite_link l JOIN trip t ON t.id = l.trip_id
       WHERE l.token_hash = ? AND l.revoked_at IS NULL AND t.deleted_at IS NULL`,
    )
    .bind(await hashToken(token))
    .first<{
      trip_id: string;
      role: LinkRole;
      created_by: string;
      title: string;
      start_date: string | null;
      end_date: string | null;
    }>();
}

export async function previewInvite(db: D1Database, token: string, userId: string) {
  const invite = await findInvite(db, token);
  if (!invite) throw new TripError(404, "invite-not-found");
  const inviter = await db
    .prepare("SELECT name, avatar_url FROM user WHERE id = ?")
    .bind(invite.created_by)
    .first<{ name: string; avatar_url: string | null }>();
  const counts = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM trip_member WHERE trip_id = ?) AS members,
              (SELECT COUNT(*) FROM place WHERE trip_id = ? AND deleted = 0) AS places,
              (SELECT COUNT(*) FROM day WHERE trip_id = ? AND deleted = 0) AS days`,
    )
    .bind(invite.trip_id, invite.trip_id, invite.trip_id)
    .first<{ members: number; places: number; days: number }>();
  const { results: countries } = await db
    .prepare(
      "SELECT DISTINCT country_code FROM trip_destination WHERE trip_id = ? AND deleted = 0 ORDER BY position",
    )
    .bind(invite.trip_id)
    .all<{ country_code: string }>();
  return {
    tripId: invite.trip_id,
    title: invite.title,
    startDate: invite.start_date,
    endDate: invite.end_date,
    role: invite.role,
    inviterName: inviter?.name ?? "Someone",
    inviterAvatarUrl: inviter?.avatar_url ?? null,
    memberCount: counts?.members ?? 1,
    placeCount: counts?.places ?? 0,
    dayCount: counts?.days ?? 0,
    countries: countries.map((c) => c.country_code),
    myRole: await roleIn(db, invite.trip_id, userId),
  };
}

/**
 * Joins with the link's role; an existing member is only ever moved up, never down. The link has to
 * be on at that very moment: whoever is being removed can't come back with it in the same instant.
 */
export async function acceptInvite(db: D1Database, token: string, userId: string) {
  const invite = await findInvite(db, token);
  if (!invite) throw new TripError(404, "invite-not-found");
  const current = await roleIn(db, invite.trip_id, userId);
  const hash = await hashToken(token);
  if (!current) {
    await db.batch([
      db
        .prepare(
          // Not active yet: joining isn't editing.
          `INSERT INTO trip_member (trip_id, user_id, role, joined_at)
           SELECT trip_id, ?, role, ? FROM invite_link WHERE token_hash = ? AND revoked_at IS NULL
           ON CONFLICT DO NOTHING`,
        )
        .bind(userId, Date.now(), hash),
      newVersion(db, invite.trip_id),
    ]);
  } else if (ROLE_RANK[invite.role] > ROLE_RANK[current]) {
    await db.batch([
      db
        .prepare(
          `UPDATE trip_member SET role = ? WHERE trip_id = ? AND user_id = ? AND role != 'owner'
             AND EXISTS (SELECT 1 FROM invite_link WHERE token_hash = ? AND revoked_at IS NULL)`,
        )
        .bind(invite.role, invite.trip_id, userId, hash),
      newVersion(db, invite.trip_id),
    ]);
  }
  const role = await roleIn(db, invite.trip_id, userId);
  if (!role) throw new TripError(404, "invite-not-found");
  return { tripId: invite.trip_id, role };
}

// ---------- photos ----------

export const MAX_PHOTO_BYTES = 400 * 1024;
const PHOTO_TYPES = new Set(["image/webp", "image/jpeg", "image/png"]);

export async function uploadPhoto(
  db: D1Database,
  photosDb: D1Database,
  tripId: string,
  userId: string,
  request: Request,
): Promise<{ id: string; version: number }> {
  await requireRole(db, tripId, userId, "editor");
  const mime = (request.headers.get("content-type") ?? "").split(";")[0]!.trim();
  if (!PHOTO_TYPES.has(mime)) throw new TripError(415, "not-an-image");
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_PHOTO_BYTES) throw new TripError(413, "photo-too-large");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength === 0) throw new TripError(400, "empty-photo");
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new TripError(413, "photo-too-large");

  const url = new URL(request.url);
  const placeId = url.searchParams.get("placeId");
  if (placeId !== null && !isRowId(placeId)) throw new TripError(400, "bad-place");
  const width = Number(url.searchParams.get("width")) || null;
  const height = Number(url.searchParams.get("height")) || null;
  const id = newId();
  const now = Date.now();

  await photosDb
    .prepare("INSERT INTO photo_blob (id, trip_id, mime, bytes, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(id, tripId, mime, bytes, now)
    .run();
  try {
    await db.batch([
      db
        .prepare("UPDATE trip SET version = version + 1, updated_at = ? WHERE id = ?")
        .bind(now, tripId),
      db
        .prepare(
          `INSERT INTO photo (id, trip_id, place_id, width, height, size, mime, uploaded_by, version, updated_at, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, (SELECT version FROM trip WHERE id = ?), ?, ?)`,
        )
        .bind(
          id,
          tripId,
          placeId,
          width,
          height,
          bytes.byteLength,
          mime,
          userId,
          tripId,
          now,
          userId,
        ),
    ]);
  } catch (error) {
    await photosDb.prepare("DELETE FROM photo_blob WHERE id = ?").bind(id).run();
    throw error;
  }
  const row = await db
    .prepare("SELECT version FROM trip WHERE id = ?")
    .bind(tripId)
    .first<{ version: number }>();
  return { id, version: row?.version ?? 0 };
}

export async function readPhoto(
  db: D1Database,
  photosDb: D1Database,
  photoId: string,
  userId: string,
): Promise<{ mime: string; bytes: ArrayBuffer }> {
  if (!isRowId(photoId)) throw new TripError(404, "photo-not-found");
  const photo = await db
    .prepare("SELECT trip_id FROM photo WHERE id = ? AND deleted = 0")
    .bind(photoId)
    .first<{ trip_id: string }>();
  if (!photo) throw new TripError(404, "photo-not-found");
  await requireRole(db, photo.trip_id, userId, "viewer");
  return readPhotoBytes(photosDb, photoId);
}

/** The picture itself. The caller has checked that it may be seen. */
export async function readPhotoBytes(
  photosDb: D1Database,
  photoId: string,
): Promise<{ mime: string; bytes: ArrayBuffer }> {
  const blob = await photosDb
    .prepare("SELECT mime, bytes FROM photo_blob WHERE id = ?")
    .bind(photoId)
    .first<{ mime: string; bytes: ArrayBuffer | number[] }>();
  if (!blob) throw new TripError(404, "photo-not-found");
  const bytes = Array.isArray(blob.bytes) ? new Uint8Array(blob.bytes).buffer : blob.bytes;
  return { mime: blob.mime, bytes };
}

export async function photoUsage(photosDb: D1Database): Promise<{ count: number; bytes: number }> {
  const row = await photosDb
    .prepare("SELECT COUNT(*) AS count, COALESCE(SUM(LENGTH(bytes)), 0) AS bytes FROM photo_blob")
    .first<{ count: number; bytes: number }>();
  return { count: row?.count ?? 0, bytes: row?.bytes ?? 0 };
}
