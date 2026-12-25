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
  {
    id: "0002_trip_contents_and_sharing",
    statements: [
      // Every synced row carries the trip's change counter at the time it was written, so a
      // phone can ask for "everything after version N". Deleted rows stay as tombstones.
      `ALTER TABLE trip ADD COLUMN version INTEGER NOT NULL DEFAULT 1`,
      `ALTER TABLE trip ADD COLUMN currency TEXT`,
      `ALTER TABLE trip ADD COLUMN updated_by TEXT`,
      `ALTER TABLE trip_destination ADD COLUMN version INTEGER NOT NULL DEFAULT 1`,
      `ALTER TABLE trip_destination ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0`,
      `ALTER TABLE trip_destination ADD COLUMN updated_at INTEGER`,
      `ALTER TABLE trip_destination ADD COLUMN updated_by TEXT`,
      `ALTER TABLE trip_member ADD COLUMN last_active_at INTEGER`,
      `CREATE TABLE day (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        date TEXT,
        destination_id TEXT,
        label TEXT,
        start_place_id TEXT,
        position REAL NOT NULL DEFAULT 0,
        version INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        updated_by TEXT
      )`,
      `CREATE INDEX day_trip ON day(trip_id, version)`,
      `CREATE TABLE stop (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        day_id TEXT NOT NULL,
        kind TEXT NOT NULL,
        place_id TEXT,
        branch_id TEXT,
        text TEXT,
        slot TEXT,
        time TEXT,
        notes TEXT,
        done INTEGER NOT NULL DEFAULT 0,
        position REAL NOT NULL DEFAULT 0,
        version INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        updated_by TEXT
      )`,
      `CREATE INDEX stop_trip ON stop(trip_id, version)`,
      `CREATE TABLE place (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        destination_id TEXT,
        name TEXT NOT NULL,
        alt_name TEXT,
        category TEXT NOT NULL,
        note TEXT,
        source_url TEXT,
        added_by TEXT,
        provider TEXT NOT NULL DEFAULT 'manual',
        provider_ref TEXT,
        lat REAL,
        lng REAL,
        coordinates_approximate INTEGER NOT NULL DEFAULT 0,
        address TEXT,
        opening_hours TEXT,
        website TEXT,
        phone TEXT,
        price_range TEXT,
        rating REAL,
        review_count INTEGER,
        wikidata TEXT,
        image_url TEXT,
        image_credit TEXT,
        image_licence TEXT,
        image_source_url TEXT,
        facts_source TEXT,
        fetched_on TEXT,
        status_note TEXT,
        branches TEXT,
        visited INTEGER NOT NULL DEFAULT 0,
        version INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        updated_by TEXT
      )`,
      `CREATE INDEX place_trip ON place(trip_id, version)`,
      `CREATE TABLE photo (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        place_id TEXT,
        width INTEGER,
        height INTEGER,
        size INTEGER NOT NULL,
        mime TEXT NOT NULL,
        uploaded_by TEXT,
        version INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        updated_by TEXT
      )`,
      `CREATE INDEX photo_trip ON photo(trip_id, version)`,
      `CREATE TABLE comment (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        stop_id TEXT,
        place_id TEXT,
        user_id TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        version INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        updated_by TEXT
      )`,
      `CREATE INDEX comment_trip ON comment(trip_id, version)`,
      `CREATE TABLE checklist_item (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        owner_user_id TEXT,
        label TEXT NOT NULL,
        category TEXT,
        done INTEGER NOT NULL DEFAULT 0,
        position REAL NOT NULL DEFAULT 0,
        version INTEGER NOT NULL,
        deleted INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL,
        updated_by TEXT
      )`,
      `CREATE INDEX checklist_trip ON checklist_item(trip_id, version)`,
      `CREATE TABLE invite_link (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        role TEXT NOT NULL CHECK (role IN ('editor', 'viewer')),
        token_hash TEXT NOT NULL UNIQUE,
        created_by TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        revoked_at INTEGER
      )`,
      `CREATE INDEX invite_link_trip ON invite_link(trip_id, role)`,
      `CREATE TABLE member_pref (
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
        starred TEXT NOT NULL DEFAULT '[]',
        walk_limit_km REAL NOT NULL DEFAULT 1.2,
        PRIMARY KEY (trip_id, user_id)
      )`,
    ],
  },
  {
    id: "0003_currency_per_country",
    statements: [
      // {"JP": "JPY", "KR": "KRW"}: the money used in each country of the trip.
      `ALTER TABLE trip ADD COLUMN currencies TEXT`,
      // The old single trip currency only ever applied to the first country; carry it over.
      `UPDATE trip SET currencies = json_object(
         (SELECT d.country_code FROM trip_destination d
          WHERE d.trip_id = trip.id AND d.deleted = 0 ORDER BY d.position LIMIT 1),
         currency)
       WHERE currency IS NOT NULL
         AND EXISTS (SELECT 1 FROM trip_destination d WHERE d.trip_id = trip.id AND d.deleted = 0)`,
    ],
  },
  {
    id: "0004_geo_cache",
    statements: [
      // Place-search results (public map data, no user), kept for a week as Nominatim asks.
      `CREATE TABLE geo_cache (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      )`,
      `CREATE INDEX geo_cache_expires ON geo_cache (expires_at)`,
    ],
  },
  {
    id: "0005_arrival_card",
    statements: [
      // One person's saved arrival card. Not a synced row: it's private unless `shared` is 1.
      // Its file, if any, is the photo_blob with the same id in PHOTOS_DB.
      `CREATE TABLE arrival_card (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL REFERENCES trip(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES user(id) ON DELETE CASCADE,
        country_code TEXT NOT NULL,
        traveller TEXT NOT NULL,
        reference TEXT,
        arrival_date TEXT,
        mime TEXT,
        size INTEGER NOT NULL DEFAULT 0,
        shared INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      )`,
      `CREATE INDEX arrival_card_trip ON arrival_card(trip_id, user_id)`,
      `CREATE INDEX arrival_card_user ON arrival_card(user_id)`,
    ],
  },
  {
    id: "0006_ways_to_travel",
    statements: [
      // How to get to a stop, as chosen, in JSON: TravelChoice in src/lib/model.ts.
      `ALTER TABLE stop ADD COLUMN travel TEXT`,
      // "transit" or "drive": what a day takes when it's too far to walk.
      `ALTER TABLE day ADD COLUMN ride TEXT`,
    ],
  },
];

/** Tables in the photos database (PHOTOS_DB): the image bytes only. */
export const PHOTO_MIGRATIONS: { id: string; statements: string[] }[] = [
  {
    id: "0001_photo_blobs",
    statements: [
      `CREATE TABLE photo_blob (
        id TEXT PRIMARY KEY,
        trip_id TEXT NOT NULL,
        mime TEXT NOT NULL,
        bytes BLOB NOT NULL,
        created_at INTEGER NOT NULL
      )`,
    ],
  },
];

const ready = new WeakMap<D1Database, Promise<void>>();

/** Applies missing migrations once per database per server instance. */
export function ensureMigrated(
  db: D1Database,
  migrations: { id: string; statements: string[] }[] = MIGRATIONS,
): Promise<void> {
  let promise = ready.get(db);
  if (!promise) {
    promise = migrate(db, migrations).catch((error) => {
      ready.delete(db);
      throw error;
    });
    ready.set(db, promise);
  }
  return promise;
}

async function migrate(
  db: D1Database,
  migrations: { id: string; statements: string[] }[],
): Promise<void> {
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS _migration (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)",
    )
    .run();
  const { results } = await db.prepare("SELECT id FROM _migration").all<{ id: string }>();
  const applied = new Set(results.map((row) => row.id));
  for (const migration of migrations) {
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
