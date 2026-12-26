/**
 * The shared trip data model: what each synced row looks like and which fields may be written.
 * Used by the server (validation, SQL) and the client (types, optimistic updates).
 */

/** `owner` is an admin of the group on screen; a trip can have several (see `Member.mainAdmin`). */
export type TripRole = "owner" | "editor" | "viewer";
/** What an invite link lets people do. */
export type LinkRole = Exclude<TripRole, "owner">;
/** What changing or removing a person did to the invite links: these were on and are off now. */
export interface MemberChange {
  linksOff: LinkRole[];
}

export const CATEGORIES = [
  "food",
  "cafe",
  "attraction",
  "shopping",
  "nature",
  "nightlife",
  "stay",
  "transport",
  "other",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const SLOTS = ["breakfast", "lunch", "dinner", "coffee", "night"] as const;
export type Slot = (typeof SLOTS)[number];

export const STOP_KINDS = ["place", "note"] as const;
export type StopKind = (typeof STOP_KINDS)[number];

/** Ways to get from one stop to the next. */
export const TRAVEL_MODES = ["walk", "transit", "drive"] as const;
export type TravelMode = (typeof TRAVEL_MODES)[number];
/** What a day prefers for hops that are too far to walk. */
export const RIDES = ["transit", "drive"] as const;
export type Ride = (typeof RIDES)[number];

export interface Coordinates {
  lat: number;
  lng: number;
}

/** How to get to a stop, once somebody has chosen. Without it the plan suggests a way. */
export interface TravelChoice {
  mode: TravelMode;
  /** The journey it was chosen for. From or to somewhere else it's another journey: ask again. */
  from: Coordinates;
  to: Coordinates;
  /** The chosen public transport route, by its lines: "G" or "Z>G". It finds it in a timetable. */
  route?: string;
  /** The same lines for people: "Metro 2, bus 4". Shown where the timetable isn't at hand. */
  lines?: string;
  /** With a route, its minutes when it was chosen. Without one, minutes a traveller typed. */
  minutes?: number;
}

/** A separately listed branch of one brand (kept as JSON on the place). */
export interface PlaceBranch {
  id: string;
  name?: string;
  address?: string;
  lat?: number;
  lng?: number;
  openingHours?: string;
  providerRef?: string;
  coordinatesApproximate?: boolean;
  statusNote?: string;
}

interface Synced {
  id: string;
  version: number;
  deleted: boolean;
  updatedAt: number;
  updatedBy: string | null;
}

export interface Trip {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  travellers: number | null;
  /** Old single currency (first country only). Read `currencies` instead. */
  currency: string | null;
  /** The money used in each country of the trip (ISO 4217 by country code), as chosen. */
  currencies: Record<string, string>;
  version: number;
  updatedAt: number;
  updatedBy: string | null;
}

export interface Destination extends Synced {
  countryCode: string;
  city: string | null;
  lat: number | null;
  lng: number | null;
  osmRef: string | null;
  position: number;
}

export interface Day extends Synced {
  date: string | null;
  destinationId: string | null;
  label: string | null;
  /** A place (usually a stay or a transport hub) the day's route starts from. */
  startPlaceId: string | null;
  /** What to take when it's too far to walk; null lets the plan suggest. */
  ride: Ride | null;
  position: number;
}

export interface Stop extends Synced {
  dayId: string;
  kind: StopKind;
  placeId: string | null;
  branchId: string | null;
  text: string | null;
  slot: Slot | null;
  time: string | null;
  notes: string | null;
  done: boolean;
  /** How to get here from the stop before. */
  travel: TravelChoice | null;
  position: number;
}

/** A saved arrival card (see src/server/arrival-cards.ts): one person's, private until shared. */
export interface ArrivalCard {
  id: string;
  /** Who saved it. */
  userId: string;
  countryCode: string;
  /** Whose card it is, as typed ("Mum" is fine). */
  traveller: string;
  reference: string | null;
  arrivalDate: string | null;
  /** Null when only a reference number was saved. */
  mime: string | null;
  size: number;
  /** Shown to everyone on the trip. */
  shared: boolean;
  createdAt: number;
}

export type FactsSource = "openstreetmap" | "google" | "traveller" | "saigon-app";

export interface Place extends Synced {
  destinationId: string | null;
  name: string;
  altName: string | null;
  category: Category;
  note: string | null;
  sourceUrl: string | null;
  addedBy: string | null;
  provider: "osm" | "google" | "manual";
  providerRef: string | null;
  lat: number | null;
  lng: number | null;
  coordinatesApproximate: boolean;
  address: string | null;
  openingHours: string | null;
  website: string | null;
  phone: string | null;
  priceRange: string | null;
  /** Only ever set from a checked source (imported Saigon data); never guessed. */
  rating: number | null;
  reviewCount: number | null;
  wikidata: string | null;
  imageUrl: string | null;
  imageCredit: string | null;
  imageLicence: string | null;
  imageSourceUrl: string | null;
  factsSource: FactsSource | null;
  /** YYYY-MM-DD the facts were fetched or checked. */
  fetchedOn: string | null;
  statusNote: string | null;
  branches: PlaceBranch[];
  visited: boolean;
}

export interface Photo extends Synced {
  placeId: string | null;
  width: number | null;
  height: number | null;
  size: number;
  mime: string;
  uploadedBy: string | null;
  /** Where to load it, when that isn't the members' address (a trip opened with a view link). */
  url?: string;
}

export interface Comment extends Synced {
  stopId: string | null;
  placeId: string | null;
  userId: string;
  body: string;
  createdAt: number;
}

export interface ChecklistItem extends Synced {
  /** null = shared with the whole trip; a user id = that member's personal list. */
  ownerUserId: string | null;
  label: string;
  category: string | null;
  done: boolean;
  position: number;
}

export interface Member {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: TripRole;
  /** The one admin who chooses the other admins and may delete the trip. */
  mainAdmin?: boolean;
  joinedAt: number;
  lastActiveAt: number | null;
}

export interface MyTripPrefs {
  starred: string[];
  walkLimitKm: number;
}

export type EntityType =
  "destination" | "day" | "stop" | "place" | "photo" | "comment" | "checklist";

export interface EntityMap {
  destination: Destination;
  day: Day;
  stop: Stop;
  place: Place;
  photo: Photo;
  comment: Comment;
  checklist: ChecklistItem;
}

/** What one poll returns. */
export interface TripStateResponse {
  version: number;
  unchanged?: boolean;
  trip?: Trip;
  myRole?: TripRole;
  members?: Member[];
  /** Anyone holding the view-only link can look without signing in. Only told to members. */
  viewLinkOn?: boolean;
  prefs?: MyTripPrefs;
  rows?: { [K in EntityType]?: EntityMap[K][] };
}

// ---------- operations ----------

export type Op =
  | { op: "put"; type: EntityType; id: string; fields: Record<string, unknown> }
  | { op: "del"; type: EntityType; id: string }
  | {
      op: "trip";
      fields: Partial<
        Pick<Trip, "title" | "startDate" | "endDate" | "travellers" | "currency" | "currencies">
      >;
    };

// ---------- field rules ----------

type Kind =
  | { kind: "text"; max: number }
  | { kind: "id" }
  | { kind: "date" }
  | { kind: "time" }
  | { kind: "number"; min?: number; max?: number }
  | { kind: "int"; min?: number; max?: number }
  | { kind: "bool" }
  | { kind: "enum"; values: readonly string[] }
  | { kind: "url" }
  | { kind: "branches" }
  | { kind: "travel" };

export interface FieldRule {
  column: string;
  type: Kind;
  /** May be null; required fields must be present when a row is first created. */
  nullable: boolean;
}

const text = (column: string, max: number, nullable = true): FieldRule => ({
  column,
  type: { kind: "text", max },
  nullable,
});
const id = (column: string, nullable = true): FieldRule => ({
  column,
  type: { kind: "id" },
  nullable,
});
const num = (column: string, min?: number, max?: number): FieldRule => ({
  column,
  type: {
    kind: "number",
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
  },
  nullable: true,
});
const bool = (column: string): FieldRule => ({ column, type: { kind: "bool" }, nullable: false });
const position = (): FieldRule => ({
  column: "position",
  type: { kind: "number" },
  nullable: false,
});

export interface TableRule {
  table: string;
  fields: Record<string, FieldRule>;
  /** Fields that must be given when the row is created. */
  required: string[];
}

export const TABLES: Record<EntityType, TableRule> = {
  destination: {
    table: "trip_destination",
    fields: {
      countryCode: { column: "country_code", type: { kind: "enum", values: [] }, nullable: false },
      city: text("city", 120),
      lat: num("lat", -90, 90),
      lng: num("lng", -180, 180),
      osmRef: text("osm_ref", 40),
      position: position(),
    },
    required: ["countryCode"],
  },
  day: {
    table: "day",
    fields: {
      date: { column: "date", type: { kind: "date" }, nullable: true },
      destinationId: id("destination_id"),
      label: text("label", 80),
      startPlaceId: id("start_place_id"),
      ride: { column: "ride", type: { kind: "enum", values: RIDES }, nullable: true },
      position: position(),
    },
    required: [],
  },
  stop: {
    table: "stop",
    fields: {
      dayId: id("day_id", false),
      kind: { column: "kind", type: { kind: "enum", values: STOP_KINDS }, nullable: false },
      placeId: id("place_id"),
      branchId: text("branch_id", 64),
      text: text("text", 300),
      slot: { column: "slot", type: { kind: "enum", values: SLOTS }, nullable: true },
      time: { column: "time", type: { kind: "time" }, nullable: true },
      notes: text("notes", 2000),
      done: bool("done"),
      travel: { column: "travel", type: { kind: "travel" }, nullable: true },
      position: position(),
    },
    required: ["dayId", "kind"],
  },
  place: {
    table: "place",
    fields: {
      destinationId: id("destination_id"),
      name: text("name", 160, false),
      altName: text("alt_name", 160),
      category: { column: "category", type: { kind: "enum", values: CATEGORIES }, nullable: false },
      note: text("note", 2000),
      sourceUrl: { column: "source_url", type: { kind: "url" }, nullable: true },
      provider: {
        column: "provider",
        type: { kind: "enum", values: ["osm", "google", "manual"] },
        nullable: false,
      },
      providerRef: text("provider_ref", 120),
      lat: num("lat", -90, 90),
      lng: num("lng", -180, 180),
      coordinatesApproximate: bool("coordinates_approximate"),
      address: text("address", 300),
      openingHours: text("opening_hours", 400),
      website: { column: "website", type: { kind: "url" }, nullable: true },
      phone: text("phone", 40),
      priceRange: text("price_range", 80),
      rating: num("rating", 0, 5),
      reviewCount: { column: "review_count", type: { kind: "int", min: 0 }, nullable: true },
      wikidata: text("wikidata", 20),
      imageUrl: { column: "image_url", type: { kind: "url" }, nullable: true },
      imageCredit: text("image_credit", 300),
      imageLicence: text("image_licence", 120),
      imageSourceUrl: { column: "image_source_url", type: { kind: "url" }, nullable: true },
      factsSource: {
        column: "facts_source",
        type: { kind: "enum", values: ["openstreetmap", "google", "traveller", "saigon-app"] },
        nullable: true,
      },
      fetchedOn: { column: "fetched_on", type: { kind: "date" }, nullable: true },
      statusNote: text("status_note", 600),
      branches: { column: "branches", type: { kind: "branches" }, nullable: false },
      visited: bool("visited"),
    },
    required: ["name", "category"],
  },
  // Photos are created by the upload endpoint; ops may only re-link or delete them.
  photo: {
    table: "photo",
    fields: { placeId: id("place_id") },
    required: [],
  },
  comment: {
    table: "comment",
    fields: {
      stopId: id("stop_id"),
      placeId: id("place_id"),
      body: text("body", 1000, false),
    },
    required: ["body"],
  },
  checklist: {
    table: "checklist_item",
    fields: {
      // true = my personal list; false/absent = shared. Mapped to owner_user_id by the server.
      personal: { column: "owner_user_id", type: { kind: "bool" }, nullable: false },
      label: text("label", 200, false),
      category: text("category", 60),
      done: bool("done"),
      position: position(),
    },
    required: ["label"],
  },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ID = /^[A-Za-z0-9_-]{1,64}$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function isRowId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}

export function isCountryCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z]{2}$/.test(value);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function cleanBranches(value: unknown): PlaceBranch[] | undefined {
  if (!Array.isArray(value) || value.length > 30) return undefined;
  const out: PlaceBranch[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") return undefined;
    const b = raw as Record<string, unknown>;
    if (!isRowId(b["id"])) return undefined;
    const branch: PlaceBranch = { id: b["id"] };
    for (const key of ["name", "address", "openingHours", "providerRef", "statusNote"] as const) {
      const v = b[key];
      if (typeof v === "string" && v.length <= 400) branch[key] = v;
    }
    for (const key of ["lat", "lng"] as const) {
      const v = b[key];
      if (typeof v === "number" && Number.isFinite(v)) branch[key] = v;
    }
    if (b["coordinatesApproximate"] === true) branch.coordinatesApproximate = true;
    out.push(branch);
  }
  return out;
}

/** Within about 10 metres, which is all a journey needs. */
export function roundPoint({ lat, lng }: Coordinates): Coordinates {
  return { lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) };
}

function cleanPoint(value: unknown): Coordinates | null {
  const { lat, lng } = (value ?? {}) as Record<string, unknown>;
  const within = (n: unknown, max: number): n is number =>
    typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= max;
  return within(lat, 90) && within(lng, 180) ? roundPoint({ lat, lng }) : null;
}

/** A day at most for minutes somebody types; a timetable's route may take several, with a ferry. */
const LONGEST_TYPED = 1440;
const LONGEST_ROUTE = 7200;

function cleanTravel(value: unknown): TravelChoice | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const { mode, from, to, route, lines, minutes } = value as Record<string, unknown>;
  const [start, end] = [cleanPoint(from), cleanPoint(to)];
  if (!TRAVEL_MODES.includes(mode as TravelMode) || !start || !end) return undefined;
  const travel: TravelChoice = { mode: mode as TravelMode, from: start, to: end };
  if (route !== undefined) {
    if (typeof route !== "string" || !route || route.length > 200) return undefined;
    travel.route = route;
  }
  if (lines !== undefined) {
    if (typeof lines !== "string" || !lines || lines.length > 200 || !route) return undefined;
    travel.lines = lines;
  }
  if (minutes !== undefined) {
    const longest = route ? LONGEST_ROUTE : LONGEST_TYPED;
    if (!Number.isInteger(minutes) || (minutes as number) < 1 || (minutes as number) > longest)
      return undefined;
    travel.minutes = minutes as number;
  }
  return travel;
}

/**
 * Checks one field value. Returns `{ ok: true, value }` with the cleaned value, or `{ ok: false }`.
 * Strings are trimmed; empty optional strings become null.
 */
export function checkField(
  rule: FieldRule,
  value: unknown,
): { ok: true; value: unknown } | { ok: false } {
  if (value === null || value === undefined) {
    return rule.nullable ? { ok: true, value: null } : { ok: false };
  }
  const t = rule.type;
  switch (t.kind) {
    case "text": {
      if (typeof value !== "string") return { ok: false };
      const trimmed = value.trim();
      if (trimmed.length > t.max) return { ok: false };
      if (!trimmed) return rule.nullable ? { ok: true, value: null } : { ok: false };
      return { ok: true, value: trimmed };
    }
    case "id":
      return isRowId(value) ? { ok: true, value } : { ok: false };
    case "date":
      return isIsoDate(value) ? { ok: true, value } : { ok: false };
    case "time":
      return typeof value === "string" && TIME.test(value) ? { ok: true, value } : { ok: false };
    case "number":
    case "int": {
      if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false };
      if (t.kind === "int" && !Number.isInteger(value)) return { ok: false };
      if (t.min !== undefined && value < t.min) return { ok: false };
      if (t.max !== undefined && value > t.max) return { ok: false };
      return { ok: true, value };
    }
    case "bool":
      return typeof value === "boolean" ? { ok: true, value } : { ok: false };
    case "enum":
      // An empty list means "checked elsewhere" (country codes).
      if (t.values.length === 0) return isCountryCode(value) ? { ok: true, value } : { ok: false };
      return typeof value === "string" && t.values.includes(value)
        ? { ok: true, value }
        : { ok: false };
    case "url":
      return typeof value === "string" && value.length <= 2000 && isHttpUrl(value)
        ? { ok: true, value }
        : { ok: false };
    case "branches": {
      const branches = cleanBranches(value);
      return branches ? { ok: true, value: branches } : { ok: false };
    }
    case "travel": {
      const travel = cleanTravel(value);
      return travel ? { ok: true, value: travel } : { ok: false };
    }
  }
}

/** Fractional position between two neighbours, for inserting without renumbering. */
/**
 * The position that puts `movingId` at `index` in `rows` (already in order), counting the
 * other rows only. Used for drag-and-drop.
 */
export function positionAt(
  rows: { id: string; position: number }[],
  movingId: string,
  index: number,
): number {
  const rest = rows.filter((r) => r.id !== movingId);
  const at = Math.max(0, Math.min(index, rest.length));
  return positionBetween(rest[at - 1]?.position, rest[at]?.position);
}

export function positionBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return 1;
  if (before === undefined) return (after as number) - 1;
  if (after === undefined) return before + 1;
  return (before + after) / 2;
}
