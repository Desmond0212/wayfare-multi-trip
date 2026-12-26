import { Buffer } from "node:buffer";
import { newId } from "@/server/crypto";
import type { D1Database } from "@/server/db";
import { TripError, clearLeftCards, requireRole } from "@/server/trips";
import { isCountryCode, isIsoDate, isRowId, type ArrivalCard } from "@/lib/model";

/**
 * Saved arrival cards: the QR screenshot or PDF a government site gives after its form is sent,
 * and its reference number. They carry passport details, so unlike the rest of a trip they
 * belong to one person, are private until that person shares them with the trip, and never go
 * through trip sync, trip copies or exports. The file itself sits in PHOTOS_DB (`photo_blob`),
 * where only this module can reach it: /api/photos needs a `photo` row, which cards don't have.
 */

/**
 * Files are kept as base64 text: D1 sends bytes as a list of numbers, which for a file this big
 * would take several times the processor time a free request gets. A D1 value holds at most
 * 2 MB, and base64 makes a file a third bigger.
 */
export const MAX_CARD_BYTES = 1_400_000;
export const MAX_CARDS_PER_PERSON = 40;

interface CardRow {
  id: string;
  trip_id: string;
  user_id: string;
  country_code: string;
  traveller: string;
  reference: string | null;
  arrival_date: string | null;
  mime: string | null;
  size: number;
  shared: number;
  created_at: number;
}

function toCard(row: CardRow): ArrivalCard {
  return {
    id: row.id,
    userId: row.user_id,
    countryCode: row.country_code,
    traveller: row.traveller,
    reference: row.reference,
    arrivalDate: row.arrival_date,
    mime: row.mime,
    size: row.size,
    shared: row.shared === 1,
    createdAt: row.created_at,
  };
}

/** The caller's own cards for the trip, and those others chose to share with it. */
export async function listCards(
  db: D1Database,
  tripId: string,
  userId: string,
): Promise<ArrivalCard[]> {
  await requireRole(db, tripId, userId, "viewer");
  const { results } = await db
    .prepare(
      `SELECT * FROM arrival_card WHERE trip_id = ? AND (user_id = ? OR shared = 1)
       ORDER BY COALESCE(arrival_date, '9999'), created_at`,
    )
    .bind(tripId, userId)
    .all<CardRow>();
  return results.map(toCard);
}

function optionalText(value: unknown, max: number, field: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || value.length > max) throw new TripError(400, `bad-${field}`);
  return value.trim() || null;
}

function travellerName(value: unknown): string {
  const name = optionalText(value, 120, "traveller");
  if (!name) throw new TripError(400, "bad-traveller");
  return name;
}

function arrivalDate(value: unknown): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (!isIsoDate(value)) throw new TripError(400, "bad-date");
  return value as string;
}

/** The file's real type from its first bytes; what the sender claims is not trusted. */
export function sniffType(bytes: Uint8Array): string | null {
  const starts = (...sig: number[]) => sig.every((byte, i) => bytes[i] === byte);
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return "application/pdf";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  const webp = String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  if (starts(0x52, 0x49, 0x46, 0x46) && webp) return "image/webp";
  return null;
}

/** Saves a card from a form: country, traveller, reference, arrivalDate, shared and file. */
export async function createCard(
  db: D1Database,
  filesDb: () => Promise<D1Database>,
  tripId: string,
  userId: string,
  request: Request,
): Promise<ArrivalCard> {
  await requireRole(db, tripId, userId, "viewer");
  if (Number(request.headers.get("content-length") ?? "0") > MAX_CARD_BYTES + 20_000)
    throw new TripError(413, "card-too-large");
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new TripError(400, "bad-form");
  }
  const country = form.get("country");
  if (!isCountryCode(country)) throw new TripError(400, "bad-country");
  const traveller = travellerName(form.get("traveller"));
  const reference = optionalText(form.get("reference"), 80, "reference");
  const arrives = arrivalDate(form.get("arrivalDate"));
  const shared = form.get("shared") === "1";

  const file = form.get("file");
  let bytes: Uint8Array | null = null;
  let mime: string | null = null;
  if (file && typeof file !== "string") {
    if (file.size > MAX_CARD_BYTES) throw new TripError(413, "card-too-large");
    bytes = new Uint8Array(await file.arrayBuffer());
    mime = sniffType(bytes);
    if (!mime) throw new TripError(415, "not-a-card-file");
  }
  if (!bytes && !reference) throw new TripError(400, "empty-card");

  const count = await db
    .prepare("SELECT COUNT(*) AS n FROM arrival_card WHERE trip_id = ? AND user_id = ?")
    .bind(tripId, userId)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_CARDS_PER_PERSON) throw new TripError(400, "too-many-cards");

  const id = newId();
  const now = Date.now();
  const files = bytes ? await filesDb() : null;
  if (files)
    await files
      .prepare(
        "INSERT INTO photo_blob (id, trip_id, mime, bytes, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(id, tripId, mime, Buffer.from(bytes!).toString("base64"), now)
      .run();
  const row: CardRow = {
    id,
    trip_id: tripId,
    user_id: userId,
    country_code: country as string,
    traveller,
    reference,
    arrival_date: arrives,
    mime,
    size: bytes?.byteLength ?? 0,
    shared: shared ? 1 : 0,
    created_at: now,
  };
  const dropFile = async () => {
    if (files) await files.prepare("DELETE FROM photo_blob WHERE id = ?").bind(id).run();
  };
  let written: { id: string } | null;
  try {
    // Checked again here: the person may have left, or been removed, while the file uploaded.
    written = await db
      .prepare(
        `INSERT INTO arrival_card (id, trip_id, user_id, country_code, traveller, reference,
           arrival_date, mime, size, shared, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ? AND user_id = ?)
         RETURNING id`,
      )
      .bind(
        row.id,
        row.trip_id,
        row.user_id,
        row.country_code,
        row.traveller,
        row.reference,
        row.arrival_date,
        row.mime,
        row.size,
        row.shared,
        row.created_at,
        tripId,
        userId,
      )
      .first<{ id: string }>();
  } catch (error) {
    await dropFile();
    throw error;
  }
  if (!written) {
    await dropFile();
    throw new TripError(404, "trip-not-found");
  }
  // The file database works right now: a good moment for files it couldn't delete before.
  if (files) await clearLeftCards(db, filesDb);
  return toCard(row);
}

/** A card the caller may see; the same 404 whether it's missing, private or in another trip. */
async function visibleCard(db: D1Database, cardId: string, userId: string): Promise<CardRow> {
  const missing = () => new TripError(404, "card-not-found");
  if (!isRowId(cardId)) throw missing();
  const card = await db
    .prepare("SELECT * FROM arrival_card WHERE id = ?")
    .bind(cardId)
    .first<CardRow>();
  if (!card || (card.user_id !== userId && card.shared !== 1)) throw missing();
  await requireRole(db, card.trip_id, userId, "viewer").catch(() => {
    throw missing();
  });
  return card;
}

/** Only the person who saved a card may change, share or delete it (not even the trip's owner). */
async function ownCard(
  db: D1Database,
  tripId: string,
  cardId: string,
  userId: string,
): Promise<CardRow> {
  const card = await visibleCard(db, cardId, userId);
  if (card.trip_id !== tripId) throw new TripError(404, "card-not-found");
  if (card.user_id !== userId) throw new TripError(403, "not-your-card");
  return card;
}

export async function updateCard(
  db: D1Database,
  tripId: string,
  cardId: string,
  userId: string,
  body: Record<string, unknown>,
): Promise<ArrivalCard> {
  const card = await ownCard(db, tripId, cardId, userId);
  const next = { ...card };
  if ("traveller" in body) next.traveller = travellerName(body["traveller"]);
  if ("reference" in body) next.reference = optionalText(body["reference"], 80, "reference");
  if ("arrivalDate" in body) next.arrival_date = arrivalDate(body["arrivalDate"]);
  if ("shared" in body) {
    if (typeof body["shared"] !== "boolean") throw new TripError(400, "bad-shared");
    next.shared = body["shared"] ? 1 : 0;
  }
  if (!next.mime && !next.reference) throw new TripError(400, "empty-card");
  // Checked again here: the card of somebody who left meanwhile must not be shared again.
  const written = await db
    .prepare(
      `UPDATE arrival_card SET traveller = ?, reference = ?, arrival_date = ?, shared = ?
       WHERE id = ? AND user_id = ?
         AND EXISTS (SELECT 1 FROM trip_member WHERE trip_id = ? AND user_id = ?)
       RETURNING id`,
    )
    .bind(
      ...[next.traveller, next.reference, next.arrival_date, next.shared],
      ...[cardId, userId, tripId, userId],
    )
    .first();
  if (!written) throw new TripError(404, "card-not-found");
  return toCard(next);
}

export async function deleteCard(
  db: D1Database,
  filesDb: D1Database | undefined,
  tripId: string,
  cardId: string,
  userId: string,
) {
  await ownCard(db, tripId, cardId, userId);
  if (filesDb) await filesDb.prepare("DELETE FROM photo_blob WHERE id = ?").bind(cardId).run();
  await db.prepare("DELETE FROM arrival_card WHERE id = ?").bind(cardId).run();
}

export async function readCardFile(
  db: D1Database,
  filesDb: D1Database,
  cardId: string,
  userId: string,
): Promise<{ mime: string; bytes: Uint8Array<ArrayBuffer> }> {
  const card = await visibleCard(db, cardId, userId);
  const blob = await filesDb
    .prepare("SELECT mime, bytes FROM photo_blob WHERE id = ?")
    .bind(cardId)
    .first<{ mime: string; bytes: string }>();
  if (!card.mime || !blob) throw new TripError(404, "card-has-no-file");
  return { mime: blob.mime, bytes: new Uint8Array(Buffer.from(blob.bytes, "base64")) };
}
