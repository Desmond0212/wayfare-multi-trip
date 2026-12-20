/**
 * Place lookup for "Add a place" and the new-trip city search. OpenStreetMap (Nominatim) for
 * places, Wikidata + Wikimedia Commons for a freely licensed photo with its credit.
 *
 * Nominatim's usage policy: an identifying User-Agent, at most one request per second, and
 * results shown with "© OpenStreetMap contributors". We never bulk-download.
 */
import type { Category } from "@/lib/model";

const NOMINATIM = "https://nominatim.openstreetmap.org";
const TIMEOUT_MS = 8000;
const MAX_PAGE_BYTES = 400_000;

export class GeoError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export interface PlaceCandidate {
  /** OSM reference such as "N123", "W456" or "R789". */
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
  };
  candidates: PlaceCandidate[];
}

type Fetch = typeof fetch;

// ---------- politeness ----------

let lastNominatimCall = 0;
let nominatimQueue: Promise<unknown> = Promise.resolve();

/** One Nominatim request at a time, at least 1.1 s apart, per server instance. */
function politely<T>(task: () => Promise<T>): Promise<T> {
  const run = nominatimQueue.then(async () => {
    const wait = lastNominatimCall + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastNominatimCall = Date.now();
    return task();
  });
  nominatimQueue = run.catch(() => undefined);
  return run;
}

export function __resetGeoForTests() {
  lastNominatimCall = 0;
  nominatimQueue = Promise.resolve();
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

async function nominatim(
  fetchImpl: Fetch,
  origin: string,
  path: string,
  params: Record<string, string>,
): Promise<unknown[]> {
  const url = `${NOMINATIM}${path}?${new URLSearchParams({
    format: "jsonv2",
    addressdetails: "1",
    extratags: "1",
    namedetails: "1",
    "accept-language": "en",
    ...params,
  })}`;
  return politely(async () => {
    const response = await fetchWithTimeout(fetchImpl, url, {
      headers: { "user-agent": userAgent(origin), referer: origin },
    });
    if (response.status === 429) throw new GeoError(503, "lookup-busy");
    if (!response.ok) throw new GeoError(502, "lookup-failed");
    const data: unknown = await response.json();
    return Array.isArray(data) ? data : [];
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

// ---------- searching ----------

export interface SearchOptions {
  q: string;
  countryCodes?: string[];
  near?: { lat: number; lng: number } | null;
  /** How far around `near` to prefer, in degrees. */
  spanDeg?: number;
  kind?: "place" | "city";
  limit?: number;
}

export async function searchPlaces(
  options: SearchOptions,
  origin: string,
  fetchImpl: Fetch = fetch,
): Promise<PlaceCandidate[]> {
  const q = options.q.trim().slice(0, 200);
  if (q.length < 2) return [];
  const params: Record<string, string> = { q, limit: String(options.limit ?? 8) };
  const codes = (options.countryCodes ?? []).filter((c) => /^[A-Z]{2}$/.test(c));
  if (codes.length) params["countrycodes"] = codes.join(",").toLowerCase();
  if (options.kind === "city") params["featureType"] = "settlement";
  if (options.near) {
    const span = options.spanDeg ?? 0.35;
    const { lat, lng } = options.near;
    params["viewbox"] = [lng - span, lat + span, lng + span, lat - span].join(",");
  }
  const results = await nominatim(fetchImpl, origin, "/search", params);
  const candidates = results.map(toCandidate).filter((c): c is PlaceCandidate => !!c);
  const seen = new Set<string>();
  return candidates.filter((c) => (seen.has(c.ref) ? false : (seen.add(c.ref), true)));
}

export async function lookupPlace(
  ref: string,
  origin: string,
  fetchImpl: Fetch = fetch,
): Promise<{ candidate: PlaceCandidate; image: PlaceImage | null }> {
  if (!/^[NWR]\d{1,15}$/.test(ref)) throw new GeoError(400, "bad-ref");
  const [first] = await nominatim(fetchImpl, origin, "/lookup", { osm_ids: ref });
  const candidate = toCandidate(first);
  if (!candidate) throw new GeoError(404, "place-not-found");
  const image = candidate.wikidata
    ? await wikidataImage(candidate.wikidata, fetchImpl).catch(() => null)
    : null;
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

// ---------- understanding pasted links ----------

const GOOGLE_HOSTS =
  /^(?:www\.)?(?:google\.[a-z.]+|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl)$/i;

export function isGoogleMapsUrl(url: URL): boolean {
  if (!GOOGLE_HOSTS.test(url.hostname)) return false;
  if (url.hostname === "goo.gl" || url.hostname === "www.goo.gl")
    return url.pathname.startsWith("/maps");
  if (url.hostname.startsWith("maps.")) return true;
  return url.pathname.startsWith("/maps");
}

/** Name and pin from a full Google Maps URL. Exact `!3d…!4d…` beats the map centre `@lat,lng`. */
export function parseGoogleMapsUrl(raw: string): {
  name: string | null;
  lat: number | null;
  lng: number | null;
} {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { name: null, lat: null, lng: null };
  }
  const path = decodeURIComponent(url.pathname.replace(/\+/g, " "));
  let name: string | null = null;
  const placeMatch = /\/maps\/place\/([^/]+)/.exec(path);
  if (placeMatch) name = placeMatch[1]!.trim();
  const q = url.searchParams.get("q") ?? url.searchParams.get("query");
  let lat: number | null = null;
  let lng: number | null = null;
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(raw);
  const centre = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(path);
  const coordsInQ = q ? /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q) : null;
  const found = pin ?? coordsInQ ?? centre;
  if (found) {
    lat = Number(found[1]);
    lng = Number(found[2]);
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) lat = lng = null;
  }
  if (!name && q && !coordsInQ) name = q.trim();
  if (name && /^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(name)) name = null;
  return { name: name?.slice(0, 160) ?? null, lat, lng };
}

const PRIVATE_HOST =
  /^(localhost|.*\.local|.*\.internal|127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|\[?f[cd][0-9a-f]{2}:)/i;

function assertPublicUrl(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new GeoError(400, "bad-link");
  if (PRIVATE_HOST.test(url.hostname)) throw new GeoError(400, "bad-link");
}

/** Follows a short link's redirects (Google hosts only) to the full Maps URL. */
async function expandGoogleLink(start: URL, fetchImpl: Fetch): Promise<string> {
  let current = start;
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetchWithTimeout(fetchImpl, current.toString(), { redirect: "manual" });
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location) {
      const next = new URL(location, current);
      if (!isGoogleMapsUrl(next) && !GOOGLE_HOSTS.test(next.hostname)) break;
      current = next;
      continue;
    }
    break;
  }
  return current.toString();
}

/** og:title or <title> of an ordinary web page, to suggest a place name. */
async function pageTitle(start: URL, fetchImpl: Fetch): Promise<string | null> {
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
      current = new URL(location, current);
      continue;
    }
    break;
  }
  if (!response || !response.ok) return null;
  if (!(response.headers.get("content-type") ?? "").includes("html")) return null;
  const reader = response.body?.getReader();
  if (!reader) return null;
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
  if (!title) return null;
  const clean = stripHtml(title)
    .replace(/\s*[|·–—-]\s*(TikTok|Instagram|Facebook|YouTube|Google Maps|Tripadvisor).*$/i, "")
    .trim();
  return clean ? clean.slice(0, 160) : null;
}

export async function resolveInput(
  body: { input?: unknown; near?: unknown; countryCodes?: unknown },
  origin: string,
  fetchImpl: Fetch = fetch,
): Promise<ResolveResult> {
  const input = typeof body.input === "string" ? body.input.trim().slice(0, 2000) : "";
  if (!input) throw new GeoError(400, "empty-input");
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
  const countryCodes = Array.isArray(body.countryCodes)
    ? body.countryCodes.filter((c): c is string => typeof c === "string" && /^[A-Z]{2}$/.test(c))
    : [];

  let url: URL | null = null;
  if (/^https?:\/\//i.test(input)) {
    try {
      url = new URL(input);
    } catch {
      throw new GeoError(400, "bad-link");
    }
  }

  if (url && isGoogleMapsUrl(url)) {
    const full = await expandGoogleLink(url, fetchImpl);
    const parsed = parseGoogleMapsUrl(full);
    const pin =
      parsed.lat !== null && parsed.lng !== null ? { lat: parsed.lat, lng: parsed.lng } : null;
    let candidates: PlaceCandidate[] = [];
    if (parsed.name) {
      candidates = await searchPlaces(
        { q: parsed.name, near: pin ?? near, spanDeg: pin ? 0.02 : 0.35, limit: 8 },
        origin,
        fetchImpl,
      );
      // A pin tells us which branch: keep results near it, closest first.
      if (pin) {
        candidates = candidates
          .map((c) => ({ ...c, distanceFromLinkM: metresBetween(pin, c) }))
          .filter((c) => c.distanceFromLinkM! <= 3000)
          .sort((a, b) => a.distanceFromLinkM! - b.distanceFromLinkM!);
      }
    }
    return { understood: { from: "google-link", ...parsed }, candidates };
  }

  if (url) {
    assertPublicUrl(url);
    const title = await pageTitle(url, fetchImpl).catch(() => null);
    const candidates = title
      ? await searchPlaces({ q: title, countryCodes, near, limit: 8 }, origin, fetchImpl)
      : [];
    return { understood: { from: "link-title", name: title, lat: null, lng: null }, candidates };
  }

  const candidates = await searchPlaces(
    { q: input, countryCodes, near, limit: 8 },
    origin,
    fetchImpl,
  );
  return { understood: { from: "text", name: input, lat: null, lng: null }, candidates };
}
