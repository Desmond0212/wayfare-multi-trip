/**
 * A trip opened with its view-only link, without an account. These answers are read-only and
 * leave out what belongs to the group: the other people, comments, checklists and arrival cards.
 * An edit link is refused here: whoever can change a trip has to be somebody the group can see.
 */
import type { D1Database } from "@/server/db";
import { MAIN_ADMIN, TripError, findInvite, readPhotoBytes, rowToEntity } from "@/server/trips";
import {
  TABLES,
  type EntityType,
  type Member,
  type Trip,
  type TripStateResponse,
} from "@/lib/model";

/** What a view-only link shows, spelled out so that a new kind of row stays private by itself. */
const SHOWN: readonly EntityType[] = ["destination", "day", "stop", "place", "photo"];

/** Deleting a place leaves its photos' rows as they were, so those are checked by their place. */
const OF_A_PLACE = "place_id IN (SELECT id FROM place WHERE trip_id = ? AND deleted = 0)";

/** Columns that say who did something. */
const WHO = ["updatedBy", "addedBy", "uploadedBy"] as const;

function withoutPeople(row: Record<string, unknown>): Record<string, unknown> {
  const out = { ...row };
  for (const key of WHO) if (key in out) out[key] = null;
  return out;
}

/** The trip a working view-only link opens. */
async function linkedTrip(db: D1Database, token: string) {
  const invite = await findInvite(db, token);
  if (!invite) throw new TripError(404, "invite-not-found");
  if (invite.role !== "viewer") throw new TripError(401, "sign-in-needed");
  return invite;
}

/** What someone who isn't signed in learns from a link: enough to know who to sign in for. */
export async function previewSignedOut(db: D1Database, token: string) {
  const invite = await findInvite(db, token);
  if (!invite) throw new TripError(404, "invite-not-found");
  if (invite.role === "viewer") return { role: invite.role, tripId: invite.trip_id };
  const inviter = await db
    .prepare("SELECT name FROM user WHERE id = ?")
    .bind(invite.created_by)
    .first<{ name: string }>();
  return { role: invite.role, inviterName: inviter?.name ?? "Someone" };
}

/**
 * The whole trip as the link shows it, or just "unchanged". Never a list of changes: that would
 * also carry what the group has deleted.
 */
export async function viewLinkState(
  db: D1Database,
  token: string,
  since: number,
): Promise<TripStateResponse> {
  const { trip_id: tripId, created_by: sender } = await linkedTrip(db, token);
  const trip = await db
    .prepare(
      `SELECT id, title, start_date, end_date, travellers, currency, currencies, version, updated_at
       FROM trip WHERE id = ?`,
    )
    .bind(tripId)
    .first<Record<string, unknown>>();
  if (!trip) throw new TripError(404, "invite-not-found");
  const version = trip["version"] as number;
  if (since > 0 && since === version) return { version, unchanged: true };

  const results = (await db.batch([
    ...SHOWN.map((type) => {
      const all = `SELECT * FROM ${TABLES[type].table} WHERE trip_id = ? AND deleted = 0`;
      return type === "photo"
        ? db.prepare(`${all} AND ${OF_A_PLACE}`).bind(tripId, tripId)
        : db.prepare(all).bind(tripId);
    }),
    db
      .prepare(
        // Whoever sent the link; the main admin once that person has left.
        `SELECT u.name, m.joined_at
         FROM trip t JOIN trip_member m ON m.trip_id = t.id JOIN user u ON u.id = m.user_id
         WHERE t.id = ? AND m.user_id IN (?, ${MAIN_ADMIN})
         ORDER BY m.user_id = ? DESC LIMIT 1`,
      )
      .bind(tripId, sender, sender),
  ])) as { results?: Record<string, unknown>[] }[];

  const rows: Record<string, unknown[]> = {};
  SHOWN.forEach((type, index) => {
    const list = (results[index]?.results ?? []).map((row) => withoutPeople(rowToEntity(row)));
    if (list.length) rows[type] = list;
  });
  const from = results[SHOWN.length]?.results?.[0];
  const members: Member[] = from
    ? [
        {
          userId: "owner",
          name: from["name"] as string,
          avatarUrl: null,
          role: "owner",
          joinedAt: from["joined_at"] as number,
          lastActiveAt: null,
        },
      ]
    : [];
  return {
    version,
    trip: { ...rowToEntity(trip), updatedBy: null } as unknown as Trip,
    myRole: "viewer",
    members,
    rows: rows as NonNullable<TripStateResponse["rows"]>,
  };
}

/** A photo of the linked trip's places. */
export async function viewLinkPhoto(
  db: D1Database,
  photosDb: D1Database,
  token: string,
  photoId: string,
) {
  const { trip_id: tripId } = await linkedTrip(db, token);
  const photo = await db
    .prepare(`SELECT id FROM photo WHERE id = ? AND trip_id = ? AND deleted = 0 AND ${OF_A_PLACE}`)
    .bind(photoId, tripId, tripId)
    .first();
  if (!photo) throw new TripError(404, "photo-not-found");
  return readPhotoBytes(photosDb, photoId);
}
