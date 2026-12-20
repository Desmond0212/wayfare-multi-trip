import type { D1Database } from "@/server/db";

/**
 * Database changes, applied in order on first use (no CLI step is needed on Cloudflare).
 * Append only: never edit or reorder a migration that has reached `main`.
 */
export const MIGRATIONS: { id: string; statements: string[] }[] = [
  {
    id: "0001_accounts_and_trips",
    statements: [
      `CREATE TABLE user (
        id TEXT PRIMARY KEY,
        google_sub TEXT UNIQUE,
        email TEXT,
        name TEXT NOT NULL,
        avatar_url TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )`,
      `CREATE TABLE session (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      )`,
      `CREATE INDEX session_user ON session(user_id)`,
      `CREATE TABLE user_pref (
        user_id TEXT PRIMARY KEY REFERENCES user(id) ON DELETE CASCADE,
        home_currency TEXT NOT NULL DEFAULT 'USD'
      )`,
      `CREATE TABLE trip (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        start_date TEXT,
        end_date TEXT,
        travellers INTEGER,
        created_by TEXT NOT NULL REFERENCES user(id),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        deleted_at INTEGER
      )`,
      `CREATE TABLE trip_destination (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        country_code TEXT NOT NULL,
        city TEXT,
        lat REAL,
        lng REAL,
        osm_ref TEXT,
        position INTEGER NOT NULL
      )`,
      `CREATE INDEX trip_destination_trip ON trip_destination(trip_id, position)`,
      `CREATE TABLE trip_member (
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('owner', 'editor', 'viewer')),
        joined_at INTEGER NOT NULL,
        PRIMARY KEY (trip_id, user_id)
      )`,
      `CREATE INDEX trip_member_user ON trip_member(user_id)`,
    ],
  },
];

const ready = new WeakMap<D1Database, Promise<void>>();

/** Applies missing migrations once per database per server instance. */
export function ensureMigrated(db: D1Database): Promise<void> {
  let promise = ready.get(db);
  if (!promise) {
    promise = migrate(db).catch((error) => {
      ready.delete(db);
      throw error;
    });
    ready.set(db, promise);
  }
  return promise;
}

async function migrate(db: D1Database): Promise<void> {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS _migration (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)",
    )
    .run();
  const { results } = await db.prepare("SELECT id FROM _migration").all<{ id: string }>();
  const applied = new Set(results.map((row) => row.id));
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    // One transaction per migration; the marker row makes a second instance's attempt fail
    // on the primary key instead of applying the change twice.
    await db.batch([
      db
        .prepare("INSERT INTO _migration (id, applied_at) VALUES (?, ?)")
        .bind(migration.id, Date.now()),
      ...migration.statements.map((sql) => db.prepare(sql)),
    ]);
  }
}
