/**
 * Place lookup for "Add a place" and the new-trip city search. OpenStreetMap (Nominatim) for
 * places, Wikidata + Wikimedia Commons for a freely licensed photo with its credit.
 *
 * Nominatim's usage policy (https://operations.osmfoundation.org/policies/nominatim/): an
 * identifying User-Agent, at most one request per second, results cached on our side, and no
 * search-as-you-type. Results are shown with "© OpenStreetMap contributors". When Nominatim
 * refuses (it throttles busy cloud addresses), Geoapify's free plan answers instead, if its key
 * is set as the GEOAPIFY_API_KEY secret. Geoapify also serves OpenStreetMap data.
 */
import type { D1Database } from "@/server/db";
import {
  isGoogleHost,
  isGoogleLink,
  parseCoordinates,
  readGoogleLink,
  splitLink,
} from "@/server/google-links";
import type { Category } from "@/lib/model";

const NOMINATIM = "https://nominatim.openstreetmap.org";
const GEOAPIFY = "https://api.geoapify.com/v1/geocode";
const TIMEOUT_MS = 8000;
const MAX_PAGE_BYTES = 400_000;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * How long to keep an answer: a week when OpenStreetMap found something, a day when it found
 * nothing. A Geoapify answer only stood in for a refusal, so it's kept an hour, or not at all
 * when empty, to ask OpenStreetMap again soon.
 */
function keepAnswer(r: { results: unknown[]; source: GeoSource }): number {
  if (r.source === "geoapify") return r.results.length ? HOUR_MS : 0;
  return r.results.length ? 7 * DAY_MS : DAY_MS;
}

export class GeoError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

/** Where the search results came from. Geoapify must be credited when it answered. */
export type GeoSource = "openstreetmap" | "geoapify";

export interface PlaceCandidate {
  /** OSM reference such as "N123", "W456" or "R789"; "G:…" for a Geoapify result without one. */
  ref: string;
  name: string;
  displayName: string;
  category: Category;
  osmType: string;
  lat: number;
  lng: number;
  address: string | null;
  city: string | null;
  countryCode: string | null;
  openingHours: string | null;
  website: string | null;
  phone: string | null;
  wikidata: string | null;
  cuisine: string | null;
  /** Straight-line metres from the pin in the pasted link, when there was one. */
  distanceFromLinkM?: number;
}

export interface PlaceImage {
  url: string;
  credit: string;
  licence: string | null;
  sourceUrl: string;
}

export interface ResolveResult {
  /** What we understood from the input. */
  understood: {
    from: "google-link" | "link-title" | "text";
    name: string | null;
    lat: number | null;
    lng: number | null;
    /** True for a dropped pin or typed coordinates; false when it's only where a map was looking. */
    exact: boolean;
  };
  candidates: PlaceCandidate[];
  source: GeoSource;
}

type Fetch = typeof fetch;

/** What a lookup needs besides its input. */
export interface GeoContext {
  /** The site's origin, sent to Nominatim to identify the app. */
  origin: string;
  fetchImpl?: Fetch;
  /** Geoapify's free-plan key (a Cloudflare secret). Without it there is no fallback. */
  geoapifyKey?: string | null;
  /** Where results are cached (the main D1 database). */
  cache?: D1Database | null;
}

// ---------- politeness ----------

/** When the next Nominatim request may start: one a second per server instance. */
let nextNominatimSlot = 0;
/** After Nominatim refuses, leave it alone for a while instead of asking again at once. */
let nominatimPause: { until: number; code: "lookup-busy" | "lookup-blocked" } | null = null;
/** Longer than this in line, a request gives up at once (and Geoapify answers if set). */
const MAX_WAIT_MS = 6000;

function checkPause() {
  if (nominatimPause && Date.now() < nominatimPause.until) {
    throw new GeoError(503, nominatimPause.code);
  }
}

/**
 * Waits for this request's turn. Turns are handed out as times, not as a shared promise: on
 * Cloudflare a request must not wait on another request's promise, which never settles if that
 * request is cancelled. The pause is checked again when the turn comes.
 */
async function politely<T>(task: () => Promise<T>): Promise<T> {
  checkPause();
  const now = Date.now();
  const slot = Math.max(now, nextNominatimSlot);
  if (slot - now > MAX_WAIT_MS) throw new GeoError(503, "lookup-busy");
  nextNominatimSlot = slot + 1100;
  if (slot > now) await new Promise((r) => setTimeout(r, slot - now));
  checkPause();
  return task();
}

export function __resetGeoForTests() {
  nextNominatimSlot = 0;
  nominatimPause = null;
}

function userAgent(origin: string): string {
  return `Wayfare/1.0 (trip planner; +${origin})`;
}

async function fetchWithTimeout(fetchImpl: Fetch, url: string, init: RequestInit = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function pauseNominatim(ms: number, code: "lookup-busy" | "lookup-blocked") {
  const until = Date.now() + ms;
  if (!nominatimPause || until > nominatimPause.until || code === "lookup-blocked") {
    nominatimPause = { until, code };
  }
}

/**
 * Nominatim's answers when it won't serve us: 429 or 509/503 (bandwidth) from the server, 629
 * from its CDN when an address sends too much, 403/418 when blocked. Each becomes a clear error,
 * and is logged so it shows in Cloudflare's logs.
 */
async function nominatim(
  ctx: GeoContext,
  path: string,
  params: Record<string, string>,
): Promise<unknown> {
  const url = `${NOMINATIM}${path}?${new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    extratags: "1",
    namedetails: "1",
    "accept-language": "en",
    ...params,
  })}`;
  return politely(async () => {
    let response: Response;
    try {
      response = await fetchWithTimeout(ctx.fetchImpl ?? fetch, url, {
        headers: { "user-agent": userAgent(ctx.origin), referer: ctx.origin },
      });
    } catch (error) {
      console.warn("nominatim: no answer", path, String(error));
      throw new GeoError(502, "lookup-failed");
    }
    const text = await response.text().catch(() => "");
    if (!response.ok) {
      const retryAfter = Number(response.headers.get("retry-after"));
      console.warn("nominatim: refused", path, response.status, {
        cache: response.headers.get("x-cache"),
        retryAfter: response.headers.get("retry-after"),
        body: text.slice(0, 160),
      });
      if (response.status === 403 || response.status === 418) {
        pauseNominatim(10 * 60 * 1000, "lookup-blocked");
        throw new GeoError(503, "lookup-blocked");
      }
      if ([429, 503, 509].includes(response.status) || response.status > 599) {
        pauseNominatim(
          retryAfter > 0 ? Math.min(retryAfter, 600) * 1000 : 60 * 1000,
          "lookup-busy",
        );
        throw new GeoError(503, "lookup-busy");
      }
      throw new GeoError(502, "lookup-failed");
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      console.warn("nominatim: not JSON", path, response.status, text.slice(0, 160));
      throw new GeoError(502, "lookup-failed");
    }
  });
}

// ---------- mapping OSM results ----------

const FOOD = new Set(["restaurant", "fast_food", "food_court", "ice_cream", "bakery", "deli"]);
const NIGHT = new Set(["bar", "pub", "nightclub", "biergarten"]);
const STAY = new Set([
  "hotel",
  "hostel",
  "guest_house",
  "motel",
  "apartment",
  "chalet",
  "camp_site",
]);
const SIGHTS = new Set([
  "attraction",
  "museum",
  "viewpoint",
  "gallery",
  "zoo",
  "theme_park",
  "aquarium",
  "artwork",
  "place_of_worship",
  "theatre",
  "monument",
]);
const TRANSPORT = new Set([
  "aerodrome",
  "station",
  "bus_station",
  "ferry_terminal",
  "terminal",
  "halt",
]);

export function guessCategory(osmClass: string, osmType: string): Category {
  if (osmClass === "amenity" && osmType === "cafe") return "cafe";
  if (osmClass === "shop" && (osmType === "coffee" || osmType === "tea")) return "cafe";
  if ((osmClass === "amenity" || osmClass === "shop") && FOOD.has(osmType)) return "food";
  if (osmClass === "amenity" && NIGHT.has(osmType)) return "nightlife";
  if (osmClass === "tourism" && STAY.has(osmType)) return "stay";
  if (osmClass === "tourism" || osmClass === "historic") {
    return SIGHTS.has(osmType) || osmClass === "historic" ? "attraction" : "other";
  }
  if (osmClass === "amenity" && SIGHTS.has(osmType)) return "attraction";
  if (osmClass === "shop") return "shopping";
  if (osmClass === "leisure" || osmClass === "natural") return "nature";
  if (osmClass === "aeroway" || osmClass === "railway" || TRANSPORT.has(osmType))
    return "transport";
  if (osmClass === "public_transport") return "transport";
  return "other";
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function formatAddress(address: Record<string, unknown> | undefined): string | null {
  if (!address) return null;
  const street = [str(address["house_number"]), str(address["road"])].filter(Boolean).join(" ");
  const parts = [
    street || null,
    str(address["suburb"]) ?? str(address["quarter"]) ?? str(address["neighbourhood"]),
    str(address["city"]) ?? str(address["town"]) ?? str(address["village"]),
    str(address["postcode"]),
  ].filter((p): p is string => !!p);
  return parts.length ? parts.join(", ") : null;
}

function cityOf(address: Record<string, unknown> | undefined): string | null {
  if (!address) return null;
  return (
    str(address["city"]) ??
    str(address["town"]) ??
    str(address["village"]) ??
    str(address["municipality"]) ??
    str(address["county"]) ??
    str(address["state"])
  );
}

function safeWebsite(value: unknown): string | null {
  const text = str(value);
  if (!text) return null;
  try {
    const url = new URL(text.startsWith("http") ? text : `https://${text}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function toCandidate(raw: unknown): PlaceCandidate | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const osmType = str(r["osm_type"]);
  const osmId = r["osm_id"];
  const lat = Number(r["lat"]);
  const lng = Number(r["lon"]);
  if (!osmType || (typeof osmId !== "number" && typeof osmId !== "string")) return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const extratags = (r["extratags"] ?? {}) as Record<string, unknown>;
  const namedetails = (r["namedetails"] ?? {}) as Record<string, unknown>;
  const address = (r["address"] ?? undefined) as Record<string, unknown> | undefined;
  const displayName = str(r["display_name"]) ?? "";
  const name =
    str(namedetails["name:en"]) ??
    str(r["name"]) ??
    str(namedetails["name"]) ??
    displayName.split(",")[0]!;
  const wikidata = str(extratags["wikidata"]);
  return {
    ref: `${osmType[0]!.toUpperCase()}${osmId}`,
    name,
    displayName,
    category: guessCategory(str(r["category"]) ?? str(r["class"]) ?? "", str(r["type"]) ?? ""),
    osmType: `${str(r["category"]) ?? str(r["class"]) ?? ""}=${str(r["type"]) ?? ""}`,
    lat,
    lng,
    address: formatAddress(address),
    city: cityOf(address),
    countryCode: str(address?.["country_code"])?.toUpperCase() ?? null,
    openingHours: str(extratags["opening_hours"]),
    website: safeWebsite(extratags["website"] ?? extratags["contact:website"]),
    phone: str(extratags["phone"] ?? extratags["contact:phone"]),
    wikidata: wikidata && /^Q\d+$/.test(wikidata) ? wikidata : null,
    cuisine: str(extratags["cuisine"]),
  };
}

export function metresBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6371000 * Math.asin(Math.sqrt(h)));
}

// ---------- Geoapify (fallback, free plan) ----------

const GEOAPIFY_CATEGORY: [RegExp, Category][] = [
  [/^catering\.(cafe|coffee|tea)/, "cafe"],
  [/^catering\.(bar|pub|biergarten)/, "nightlife"],
  [/^catering/, "food"],
  [/^entertainment\.(nightclub|culture)/, "nightlife"],
  [/^accommodation/, "stay"],
  [/^(tourism|heritage|religion|entertainment\.(museum|zoo|aquarium|theme_park))/, "attraction"],
  [/^(commercial|service\.(beauty|vehicle))/, "shopping"],
  [/^(leisure|natural|national_park|beach)/, "nature"],
  [/^(public_transport|airport|transport)/, "transport"],
];

function geoapifyCategory(value: unknown): Category {
  const categories = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  for (const [pattern, category] of GEOAPIFY_CATEGORY) {
    if (categories.some((c) => typeof c === "string" && pattern.test(c))) return category;
  }
  return "other";
}

/**
 * One Geoapify result. Only OpenStreetMap results are kept, because the saved place says its
 * facts come from OpenStreetMap. Fields Geoapify leaves out stay empty, never guessed.
 */
export function geoapifyCandidate(raw: unknown): PlaceCandidate | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const lat = Number(r["lat"]);
  const lng = Number(r["lon"]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const datasource = (r["datasource"] ?? {}) as Record<string, unknown>;
  if (str(datasource["sourcename"]) !== "openstreetmap") return null;
  const osm = (datasource["raw"] ?? {}) as Record<string, unknown>;
  const osmType = str(osm["osm_type"])?.[0]?.toUpperCase();
  const osmId = Number(osm["osm_id"]);
  const placeId = str(r["place_id"]);
  const ref =
    osmType && "NWR".includes(osmType) && Number.isSafeInteger(osmId) && osmId > 0
      ? `${osmType}${osmId}`
      : placeId
        ? `G:${placeId.slice(0, 100)}`
        : null;
  if (!ref) return null;
  const formatted = str(r["formatted"]) ?? "";
  const name =
    str(osm["name:en"]) ?? str(r["name"]) ?? str(r["address_line1"]) ?? formatted.split(",")[0]!;
  if (!name) return null;
  const contact = (r["contact"] ?? {}) as Record<string, unknown>;
  const wiki = (r["wiki_and_media"] ?? {}) as Record<string, unknown>;
  const wikidata = str(osm["wikidata"]) ?? str(wiki["wikidata"]);
  const category = r["categories"] ?? r["category"];
  return {
    ref,
    name,
    displayName: formatted || name,
    category: geoapifyCategory(category),
    osmType: Array.isArray(category) ? String(category[0] ?? "") : (str(category) ?? ""),
    lat,
    lng,
    address: str(r["address_line2"]) ?? (formatted || null),
    city: str(r["city"]) ?? str(r["county"]) ?? str(r["state"]),
    countryCode: str(r["country_code"])?.toUpperCase() ?? null,
    openingHours: str(osm["opening_hours"]) ?? str(r["opening_hours"]),
    website: safeWebsite(osm["website"] ?? osm["contact:website"] ?? r["website"]),
    phone: str(osm["phone"]) ?? str(osm["contact:phone"]) ?? str(contact["phone"]),
    wikidata: wikidata && /^Q\d+$/.test(wikidata) ? wikidata : null,
    cuisine: str(osm["cuisine"]),
  };
}

async function geoapify(
  ctx: GeoContext,
  path: "/search" | "/reverse",
  params: Record<string, string>,
): Promise<PlaceCandidate[]> {
  const key = ctx.geoapifyKey;
  if (!key) throw new GeoError(503, "lookup-busy");
  const url = `${GEOAPIFY}${path}?${new URLSearchParams({ ...params, format: "json", lang: "en" })}&apiKey=${encodeURIComponent(key)}`;
  let response: Response;
  try {
    response = await fetchWithTimeout(ctx.fetchImpl ?? fetch, url);
  } catch (error) {
    console.warn("geoapify: no answer", path, String(error));
    throw new GeoError(502, "lookup-failed");
  }
  const text = await response.text().catch(() => "");
  if (!response.ok) {
    // Never log the URL: it carries the key.
    console.warn("geoapify: refused", path, response.status, text.slice(0, 160));
    throw new GeoError(response.status === 429 ? 503 : 502, "lookup-failed");
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    console.warn("geoapify: not JSON", path, text.slice(0, 160));
    throw new GeoError(502, "lookup-failed");
  }
  const results = (data as { results?: unknown }).results;
  return (Array.isArray(results) ? results : [])
    .map(geoapifyCandidate)
    .filter((c): c is PlaceCandidate => !!c);
}

/** Nominatim first; Geoapify when Nominatim won't answer and a key is set. */
async function withFallback<T>(
  ctx: GeoContext,
  primary: () => Promise<T>,
  fallback: () => Promise<T>,
): Promise<{ value: T; source: GeoSource }> {
  try {
    return { value: await primary(), source: "openstreetmap" };
  } catch (error) {
    if (!(error instanceof GeoError) || !ctx.geoapifyKey) throw error;
    return { value: await fallback(), source: "geoapify" };
  }
}

// ---------- cache ----------

/**
 * Results are cached in D1 for everyone, as Nominatim's policy asks: a week when something was
 * found, a day when nothing was. A broken cache never breaks the lookup.
 */
async function cached<T>(
  ctx: GeoContext,
  key: string,
  ttl: (value: T) => number,
  load: () => Promise<T>,
): Promise<T> {
  const db = ctx.cache;
  const now = Date.now();
  if (db) {
    try {
      const row = await db
        .prepare("SELECT value FROM geo_cache WHERE key = ? AND expires_at > ?")
        .bind(key, now)
        .first<{ value: string }>();
      if (row) return JSON.parse(row.value) as T;
    } catch (error) {
      console.warn("geo cache: read failed", String(error));
    }
  }
  const value = await load();
  const keepFor = ttl(value);
  if (db && keepFor > 0) {
    try {
      await db.batch([
        db
          .prepare(
            `INSERT INTO geo_cache (key, value, expires_at) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at`,
          )
          .bind(key, JSON.stringify(value), now + keepFor),
        db.prepare("DELETE FROM geo_cache WHERE expires_at < ?").bind(now),
      ]);
    } catch (error) {
      console.warn("geo cache: write failed", String(error));
    }
  }
  return value;
}

// ---------- searching ----------

export interface SearchOptions {
  q: string;
  /** For cities: only these countries. For places: these countries first. */
  countryCodes?: string[];
  near?: { lat: number; lng: number } | null;
  /** How far around `near` to prefer, in degrees. */
  spanDeg?: number;
  kind?: "place" | "city";
  limit?: number;
}

export interface SearchResult {
  results: PlaceCandidate[];
  source: GeoSource;
}

function cleanCodes(codes: string[] | undefined): string[] {
  return [
    ...new Set((codes ?? []).map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c))),
  ];
}

function unique(candidates: PlaceCandidate[]): PlaceCandidate[] {
  const seen = new Set<string>();
  return candidates.filter((c) => (seen.has(c.ref) ? false : (seen.add(c.ref), true)));
}

export async function searchPlaces(options: SearchOptions, ctx: GeoContext): Promise<SearchResult> {
  const q = options.q.trim().replace(/\s+/g, " ").slice(0, 200);
  if (q.length < 2) return { results: [], source: "openstreetmap" };
  const codes = cleanCodes(options.countryCodes);
  const kind = options.kind ?? "place";
  const limit = options.limit ?? 8;
  const span = options.spanDeg ?? 0.35;
  const near = options.near
    ? {
        lat: Math.round(options.near.lat * 1e4) / 1e4,
        lng: Math.round(options.near.lng * 1e4) / 1e4,
      }
    : null;
  const key = `search|${JSON.stringify([q.toLowerCase(), kind, codes, near, span, limit])}`;

  const found = await cached(ctx, key, keepAnswer, async () => {
    const { value, source } = await withFallback(
      ctx,
      async () => {
        const params: Record<string, string> = { q, limit: String(limit) };
        if (kind === "city") {
          params["featureType"] = "settlement";
          if (codes.length) params["countrycodes"] = codes.join(",").toLowerCase();
        }
        if (near) {
          params["viewbox"] = [
            near.lng - span,
            near.lat + span,
            near.lng + span,
            near.lat - span,
          ].join(",");
        }
        const data = await nominatim(ctx, "/search", params);
        return (Array.isArray(data) ? data : [])
          .map(toCandidate)
          .filter((c): c is PlaceCandidate => !!c);
      },
      () => {
        const params: Record<string, string> = { text: q, limit: String(limit) };
        if (kind === "city") {
          params["type"] = "city";
          if (codes.length) params["filter"] = `countrycode:${codes.join(",").toLowerCase()}`;
        }
        // Geoapify wants lon,lat.
        if (near) params["bias"] = `proximity:${near.lng},${near.lat}`;
        return geoapify(ctx, "/search", params);
      },
    );
    return { results: unique(value), source };
  });
  if (kind === "city" || !codes.length) return found;
  // Places in the trip's countries first, but never hide the rest.
  const inTrip = (c: PlaceCandidate) => (c.countryCode && codes.includes(c.countryCode) ? 0 : 1);
  return { ...found, results: [...found.results].sort((a, b) => inTrip(a) - inTrip(b)) };
}

/** The place at a point, for links that carry only coordinates. */
export async function placeAt(
  point: { lat: number; lng: number },
  ctx: GeoContext,
): Promise<SearchResult> {
  const lat = Math.round(point.lat * 1e5) / 1e5;
  const lng = Math.round(point.lng * 1e5) / 1e5;
  return cached(ctx, `reverse|${lat},${lng}`, keepAnswer, async () => {
    const { value, source } = await withFallback(
      ctx,
      async () => {
        const data = await nominatim(ctx, "/reverse", {
          lat: String(lat),
          lon: String(lng),
          zoom: "18",
        });
        const candidate = toCandidate(data);
        return candidate ? [candidate] : [];
      },
      () => geoapify(ctx, "/reverse", { lat: String(lat), lon: String(lng), limit: "1" }),
    );
    return { results: value, source };
  });
}

/**
 * Details and a photo for the picked result. When OpenStreetMap can't be asked, the photo still
 * comes from the Wikidata id the search already gave, and the search's facts stand.
 */
export async function lookupPlace(
  ref: string,
  ctx: GeoContext,
  knownWikidata: string | null = null,
): Promise<{ candidate: PlaceCandidate | null; image: PlaceImage | null }> {
  const isOsm = /^[NWR]\d{1,15}$/.test(ref);
  if (!isOsm && !/^G:[A-Za-z0-9]{1,100}$/.test(ref)) throw new GeoError(400, "bad-ref");
  let candidate: PlaceCandidate | null = null;
  if (isOsm) {
    try {
      candidate = await cached(
        ctx,
        `lookup|${ref}`,
        (c: PlaceCandidate | null) => (c ? 7 * DAY_MS : DAY_MS),
        async () => {
          const data = await nominatim(ctx, "/lookup", { osm_ids: ref });
          return toCandidate(Array.isArray(data) ? data[0] : null);
        },
      );
    } catch (error) {
      if (!(error instanceof GeoError)) throw error;
    }
  }
  const qid =
    candidate?.wikidata ?? (knownWikidata && /^Q\d+$/.test(knownWikidata) ? knownWikidata : null);
  const image = qid ? await wikidataImage(qid, ctx.fetchImpl ?? fetch).catch(() => null) : null;
  return { candidate, image };
}

// ---------- Wikimedia Commons photo ----------

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export async function wikidataImage(
  qid: string,
  fetchImpl: Fetch = fetch,
): Promise<PlaceImage | null> {
  if (!/^Q\d+$/.test(qid)) return null;
  const entityResponse = await fetchWithTimeout(
    fetchImpl,
    `https://www.wikidata.org/wiki/Special:EntityData/${qid}.json`,
  );
  if (!entityResponse.ok) return null;
  const entity = (await entityResponse.json()) as {
    entities?: Record<
      string,
      { claims?: Record<string, { mainsnak?: { datavalue?: { value?: unknown } } }[]> }
    >;
  };
  const file = entity.entities?.[qid]?.claims?.["P18"]?.[0]?.mainsnak?.datavalue?.value;
  if (typeof file !== "string" || !file) return null;

  const commons = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: "query",
    titles: `File:${file}`,
    prop: "imageinfo",
    iiprop: "url|extmetadata",
    iiurlwidth: "1200",
    format: "json",
    origin: "*",
  })}`;
  const infoResponse = await fetchWithTimeout(fetchImpl, commons);
  if (!infoResponse.ok) return null;
  const info = (await infoResponse.json()) as {
    query?: {
      pages?: Record<
        string,
        {
          imageinfo?: {
            thumburl?: string;
            url?: string;
            descriptionurl?: string;
            extmetadata?: Record<string, { value?: string }>;
          }[];
        }
      >;
    };
  };
  const page = Object.values(info.query?.pages ?? {})[0];
  const image = page?.imageinfo?.[0];
  const url = image?.thumburl ?? image?.url;
  if (!url || !url.startsWith("https://upload.wikimedia.org/")) return null;
  const meta = image?.extmetadata ?? {};
  const artist = meta["Artist"]?.value ? stripHtml(meta["Artist"].value) : "";
  const credit = meta["Credit"]?.value ? stripHtml(meta["Credit"].value) : "";
  return {
    url,
    credit: (artist || credit || "Wikimedia Commons contributor").slice(0, 200),
    licence: meta["LicenseShortName"]?.value
      ? stripHtml(meta["LicenseShortName"].value).slice(0, 100)
      : null,
    sourceUrl:
      image?.descriptionurl ??
      `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}`,
  };
}

// ---------- other links ----------

/**
 * Addresses a pasted link must not reach: IP literals (any form; the URL parser has already
 * turned 2130706433 or 0x7f.1 into dotted form) and local names. Cloudflare can't reach private
 * networks anyway; this guards the local dev server too.
 */
function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (host.startsWith("[") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return true;
  return (
    !host.includes(".") ||
    /(?:^|\.)(?:localhost|local|internal|intranet|lan|home\.arpa|localdomain)$/.test(host)
  );
}

function assertPublicUrl(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new GeoError(400, "bad-link");
  if (isPrivateHost(url.hostname)) throw new GeoError(400, "bad-link");
}

/** Titles of sign-in, consent, error and app-shell pages: not a place name. */
const BOILERPLATE_TITLE =
  /^(google( search| maps)?|before you continue.*|sign in.*|log ?in.*|just a moment.*|attention required.*|access denied.*|page not found.*|404.*|error.*|tiktok( - make your day)?|instagram|facebook|youtube|tripadvisor)$/i;

/** og:title or <title> of an ordinary web page, to suggest a place name. */
/**
 * og:title or <title> of an ordinary web page, to suggest a place name. A link that redirects
 * into Google (a bit.ly to Maps) is handed back as a Google link instead: Google's pages are
 * never read.
 */
async function pageTitle(
  start: URL,
  fetchImpl: Fetch,
): Promise<{ title: string | null; google: URL | null }> {
  const none = { title: null, google: null };
  let current = start;
  let response: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    assertPublicUrl(current);
    response = await fetchWithTimeout(fetchImpl, current.toString(), {
      redirect: "manual",
      headers: { accept: "text/html", "user-agent": "Mozilla/5.0 (compatible; WayfareBot/1.0)" },
    });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      void response.body?.cancel().catch(() => undefined);
      current = new URL(location, current);
      if (isGoogleHost(current)) return { title: null, google: current };
      continue;
    }
    break;
  }
  if (!response || !response.ok) return none;
  if (!(response.headers.get("content-type") ?? "").includes("html")) return none;
  const reader = response.body?.getReader();
  if (!reader) return none;
  let html = "";
  const decoder = new TextDecoder();
  while (html.length < MAX_PAGE_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    html += decoder.decode(value, { stream: true });
    if (/<\/head>/i.test(html)) break;
  }
  void reader.cancel().catch(() => undefined);
  const og =
    /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html) ??
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i.exec(html);
  const title = og?.[1] ?? /<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1];
  if (!title) return none;
  const clean = stripHtml(title)
    .replace(/\s*[|·–—-]\s*(TikTok|Instagram|Facebook|YouTube|Google Maps|Tripadvisor).*$/i, "")
    .trim();
  return {
    title: clean && !BOILERPLATE_TITLE.test(clean) ? clean.slice(0, 160) : null,
    google: null,
  };
}

// ---------- understanding pasted input ----------

/** Within this distance of an exact pin we trust a result is the linked branch. */
const SAME_PLACE_M = 3000;
/** Past this, a result is not the linked place even if nothing nearer was found. */
const SAME_AREA_M = 50_000;

function byDistance(
  candidates: PlaceCandidate[],
  pin: { lat: number; lng: number },
  exact: boolean,
): PlaceCandidate[] {
  const measured = candidates
    .map((c) => ({ ...c, distanceFromLinkM: metresBetween(pin, c) }))
    .sort((a, b) => a.distanceFromLinkM - b.distanceFromLinkM);
  if (!exact) return measured;
  const close = measured.filter((c) => c.distanceFromLinkM <= SAME_PLACE_M);
  return close.length ? close : measured.filter((c) => c.distanceFromLinkM <= SAME_AREA_M);
}

function combine(a: GeoSource, b: GeoSource): GeoSource {
  return a === "geoapify" || b === "geoapify" ? "geoapify" : "openstreetmap";
}

const GENERIC_ENDING =
  /\s+(?:&\s+)?(?:tea\s*(?:&|and)\s*coffee|coffee\s*(?:&|and)\s*tea|coffee(?: shop| house| roasters?)?|caf[eé]|restaurant|bistro|eatery|kitchen|bakery|bar|pub|store|shop|boutique|studio|gallery|hotel|hostel)$/i;

/**
 * A shorter form of a business name for a second try: Google and signs often add a description
 * ("Soha plant-based Tea & Coffee", "Okkio Caffe - Nguyen Hue") that OpenStreetMap leaves out.
 */
export function shorterName(name: string): string | null {
  let short = name
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .split(/\s+[-–—|·:]\s+/)[0]!
    .trim();
  for (let i = 0; i < 2; i++) short = short.replace(GENERIC_ENDING, "").trim();
  return short.length >= 3 && short.toLowerCase() !== name.trim().toLowerCase() ? short : null;
}

/** A pin from a link: exact (`!3d…!4d…`, a shared point) or only where the map was centred. */
interface LinkPin {
  lat: number;
  lng: number;
  exact: boolean;
}

/**
 * Searches each wording in turn and stops at the first that finds something. Results are
 * measured from the link's pin first, so far-away matches don't stop the next wording. A loose
 * wording (a shortened name) only counts near where the traveller is looking, and isn't tried
 * without somewhere to look: "Whose" alone finds ponds on other continents.
 */
async function searchWordings(
  wordings: { q: string | null | undefined; loose?: boolean }[],
  options: Omit<SearchOptions, "q">,
  ctx: GeoContext,
  pin: LinkPin | null = null,
): Promise<SearchResult> {
  const tried = new Set<string>();
  let found: SearchResult = { results: [], source: "openstreetmap" };
  for (const wording of wordings) {
    const q = wording.q?.trim();
    if (!q || tried.has(q.toLowerCase())) continue;
    const near = options.near;
    if (wording.loose && !near) continue;
    tried.add(q.toLowerCase());
    const next = await searchPlaces({ ...options, q }, ctx);
    let results = pin ? byDistance(next.results, pin, pin.exact) : next.results;
    if (wording.loose && near) {
      results = results.filter((c) => metresBetween(near, c) <= SAME_AREA_M);
    }
    found = { results, source: combine(found.source, next.source) };
    if (results.length) break;
  }
  return found;
}

export async function resolveInput(
  body: { input?: unknown; near?: unknown; countryCodes?: unknown },
  ctx: GeoContext,
): Promise<ResolveResult> {
  const input = typeof body.input === "string" ? body.input.trim().slice(0, 2000) : "";
  if (!input) throw new GeoError(400, "empty-input");
  const fetchImpl = ctx.fetchImpl ?? fetch;
  const near =
    body.near &&
    typeof body.near === "object" &&
    Number.isFinite((body.near as { lat?: unknown }).lat) &&
    Number.isFinite((body.near as { lng?: unknown }).lng)
      ? {
          lat: Number((body.near as { lat: number }).lat),
          lng: Number((body.near as { lng: number }).lng),
        }
      : null;
  const countryCodes = cleanCodes(
    Array.isArray(body.countryCodes)
      ? body.countryCodes.filter((c): c is string => typeof c === "string")
      : [],
  );

  // A link may come with words around it, copied from a chat: "Win Villa Coffee https://…".
  const split = splitLink(input);
  const hint = split && split.rest.length >= 2 ? split.rest.slice(0, 160) : null;
  let url: URL | null = null;
  if (split) {
    try {
      url = new URL(split.url);
    } catch {
      throw new GeoError(400, "bad-link");
    }
  }

  const fromGoogle = async (link: URL): Promise<ResolveResult> => {
    const read = await readGoogleLink(link, fetchImpl, TIMEOUT_MS);
    const pin: LinkPin | null =
      read.lat !== null && read.lng !== null
        ? { lat: read.lat, lng: read.lng, exact: read.exact }
        : null;
    const name = read.name ?? hint;
    let found: SearchResult = { results: [], source: "openstreetmap" };
    if (name) {
      // App links say "Name, street, city". The name alone usually finds it; an address
      // shared on its own needs the whole text; a long business name, its short form.
      found = await searchWordings(
        [{ q: name }, { q: read.label }, { q: shorterName(name), loose: true }],
        {
          countryCodes,
          near: pin ?? near,
          spanDeg: pin ? (pin.exact ? 0.05 : 0.2) : 0.35,
          limit: 8,
        },
        ctx,
        pin,
      );
    }
    // Nothing by name (or no name), but an exact pin: what's at that point.
    if (!found.results.length && pin?.exact) {
      const at = await placeAt(pin, ctx);
      found = {
        results: byDistance(at.results, pin, false),
        source: combine(found.source, at.source),
      };
    }
    return {
      understood: {
        from: "google-link",
        name,
        lat: read.lat,
        lng: read.lng,
        exact: pin?.exact ?? false,
      },
      candidates: found.results,
      source: found.source,
    };
  };

  if (url && isGoogleLink(url)) return fromGoogle(url);

  if (url) {
    assertPublicUrl(url);
    const page = await pageTitle(url, fetchImpl).catch(() => ({ title: null, google: null }));
    if (page.google) return fromGoogle(page.google);
    const title = page.title ?? hint;
    const found = title
      ? await searchWordings(
          [{ q: title }, { q: shorterName(title), loose: true }],
          { countryCodes, near, limit: 8 },
          ctx,
        )
      : { results: [], source: "openstreetmap" as const };
    return {
      understood: { from: "link-title", name: title, lat: null, lng: null, exact: false },
      candidates: found.results,
      source: found.source,
    };
  }

  const point = parseCoordinates(input);
  if (point) {
    const found = await placeAt(point, ctx);
    return {
      understood: { from: "text", name: null, ...point, exact: true },
      candidates: byDistance(found.results, point, false),
      source: found.source,
    };
  }

  const found = await searchWordings(
    [{ q: input }, { q: shorterName(input), loose: true }],
    { countryCodes, near, limit: 8 },
    ctx,
  );
  return {
    understood: { from: "text", name: input, lat: null, lng: null, exact: false },
    candidates: found.results,
    source: found.source,
  };
}
