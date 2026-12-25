/**
 * Reading Google links. We take only the place name and pin written in the link itself, or in
 * the redirects a short link goes through. We never read Google's pages, and nothing from Google
 * is saved: the name and pin only steer the OpenStreetMap search.
 *
 * Link shapes seen in 2026:
 * - Desktop share: maps.app.goo.gl/… → /maps/place/<Name>/@lat,lng,17z/data=…!3d<lat>!4d<lng>
 * - iPhone app:    maps.app.goo.gl/…?g_st=ic → maps.google.com/?q=<Name, full address>&ftid=…
 * - Android app:   maps.app.goo.gl/…?g_st=ac → /maps/place/<Name, address>/data=…
 * - Share button:  share.google/… → www.google.com/share.google?q=<token> → /search?q=<Name>
 * - Directions:    /maps/dir/<from>/<to>/@…/data=…!1d<lng>!2d<lat>
 * - A point:       /maps/place/10°46'21.1"N 106°41'52.9"E/…, ?q=10.77,106.69 or ?q=loc:…
 * Google may also send a server to consent.google.* or /sorry/ (anti-bot); both carry the
 * interrupted address in `continue`, which we read instead of the page.
 *
 * Only Google's own short-link hosts (and the share.google step on www.google.com) are ever
 * fetched, over https, without following redirects automatically.
 */

export interface LinkReading {
  /** The place's name only, e.g. "Win Villa Coffee". */
  name: string | null;
  /** Everything the link said, e.g. "Win Villa Coffee, 5 Khe Sanh, Đà Lạt". */
  label: string | null;
  lat: number | null;
  lng: number | null;
  /** True for an exact pin (`!3d…!4d…` or a shared point); false for the map's centre. */
  exact: boolean;
}

type Fetch = typeof fetch;

const EMPTY: LinkReading = { name: null, label: null, lat: null, lng: null, exact: false };

/** Google's short and share hosts. Each only redirects. */
const SHORT_HOSTS = /^(?:maps\.app\.goo\.gl|(?:www\.)?goo\.gl|share\.google|g\.co|g\.page)$/i;
/**
 * google.com, google.de, google.co.jp, google.com.vn, with any subdomain. Used only to read an
 * address that is already in hand, never to decide what to fetch: some co.XX/com.XX look-alikes
 * are not Google's.
 */
const GOOGLE_HOST = /^(?:[a-z0-9-]+\.)*google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/i;

export function isGoogleHost(url: URL): boolean {
  return SHORT_HOSTS.test(url.hostname) || GOOGLE_HOST.test(url.hostname);
}

/** The only addresses we ever fetch: Google's short links and its share.google step. */
function fetchable(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  if (SHORT_HOSTS.test(url.hostname)) return true;
  return url.hostname === "www.google.com" && url.pathname.startsWith("/share.google");
}

/** A link we read as a Google place link: short links, share links, Maps, Search and wrappers. */
export function isGoogleLink(url: URL): boolean {
  if (SHORT_HOSTS.test(url.hostname)) return true;
  if (!GOOGLE_HOST.test(url.hostname)) return false;
  if (/^(?:maps|consent)\./i.test(url.hostname)) return true;
  return /^\/(?:maps|search|url|share\.google|sorry)(?:[/?]|$)/.test(url.pathname);
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** One path segment or query value as text: "+" is a space, then percent-decoding. */
function segmentText(raw: string): string {
  return decode(raw.replace(/\+/g, " "));
}

const NUMBER = "(-?\\d{1,3}(?:\\.\\d+)?)";
const PAIR = new RegExp(`^\\s*${NUMBER}\\s*,\\s*${NUMBER}\\s*$`);

function validPair(lat: number, lng: number): { lat: number; lng: number } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** "10.7725, 106.6980" → coordinates. */
export function parseCoordinates(text: string): { lat: number; lng: number } | null {
  const match = PAIR.exec(text);
  return match ? validPair(Number(match[1]), Number(match[2])) : null;
}

/** `47°44'43.3"N 122°18'28.6"W`, the name Google gives a dropped pin. */
export function parseDegrees(text: string): { lat: number; lng: number } | null {
  const match =
    /^\s*(\d{1,2})°\s*(\d{1,2})['′]\s*([\d.]+)["″]?\s*([NS])[\s,]+(\d{1,3})°\s*(\d{1,2})['′]\s*([\d.]+)["″]?\s*([EW])\s*$/i.exec(
      text,
    );
  if (!match) return null;
  const part = (d: string, m: string, s: string, hemi: string, negative: string) =>
    (Number(d) + Number(m) / 60 + Number(s) / 3600) * (hemi.toUpperCase() === negative ? -1 : 1);
  return validPair(
    part(match[1]!, match[2]!, match[3]!, match[4]!, "S"),
    part(match[5]!, match[6]!, match[7]!, match[8]!, "W"),
  );
}

/** The name part of "Name, street, city": Google's app links add the full address. */
export function nameFromLabel(label: string): string {
  const first = label.split(/\s*,\s*/)[0]!.trim();
  return first || label.trim();
}

function withPoint(reading: LinkReading, point: { lat: number; lng: number }): LinkReading {
  return reading.exact ? reading : { ...reading, ...point, exact: true };
}

/** Adds what a piece of link text says: a name, a point, or both ("10.77,106.69(My hotel)"). */
function withText(reading: LinkReading, text: string | null): LinkReading {
  let clean = text?.replace(/\s+/g, " ").trim() ?? "";
  // Google ids ("place_id:ChIJ…", "cid:123") name nothing we can search for.
  if (!clean || /^(?:place_id|cid|ftid):/i.test(clean)) return reading;
  clean = clean.replace(/^loc:\s*/i, "");
  const labelled = /^(.*?)\s*\(([^()]+)\)$/.exec(clean);
  const labelledPoint = labelled ? parseCoordinates(labelled[1]!) : null;
  if (labelled && labelledPoint) {
    return withText(withPoint(reading, labelledPoint), labelled[2]!);
  }
  const point = parseCoordinates(clean) ?? parseDegrees(clean);
  if (point) return withPoint(reading, point);
  if (reading.label) return reading;
  return { ...reading, label: clean.slice(0, 300), name: nameFromLabel(clean).slice(0, 160) };
}

/** Name and pin written in one Google URL, without fetching anything. */
export function readGoogleUrl(raw: string, depth = 0): LinkReading {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return EMPTY;
  }
  if (depth > 3 || !isGoogleHost(url)) return EMPTY;
  // Matched on the raw path so an encoded "/" in a name ("46%2F8 Lê Thánh Tôn") stays in it.
  const path = url.pathname;
  const param = (name: string) => url.searchParams.get(name);

  // Consent and anti-bot pages: read the address they interrupted. Never their own `q`.
  if (/^consent\./i.test(url.hostname) || path.startsWith("/sorry")) {
    const next = param("continue");
    return next ? readGoogleUrl(next, depth + 1) : EMPTY;
  }
  // google.com/url?q=<link>: a wrapped link.
  if (path === "/url") {
    const next = param("q") ?? param("url");
    return next ? readGoogleUrl(next, depth + 1) : EMPTY;
  }
  // www.google.com/share.google?q=<token>: the token is not a name.
  if (path.startsWith("/share.google")) return EMPTY;

  let reading = EMPTY;
  const decoded = decode(raw);
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(decoded);
  const exactPin = pin ? validPair(Number(pin[1]), Number(pin[2])) : null;
  if (exactPin) reading = { ...reading, ...exactPin, exact: true };

  const segment = /^\/maps\/(?:place|search)\/([^/]+)/.exec(path)?.[1];
  if (segment && !segment.startsWith("@")) reading = withText(reading, segmentText(segment));

  // Directions: the last stop is the place; its pin is the last !1d<lng>!2d<lat>.
  if (path.startsWith("/maps/dir/")) {
    const stops = path
      .slice("/maps/dir/".length)
      .split("/")
      .filter((s) => s && !s.startsWith("@") && !s.startsWith("data="));
    const last = stops.at(-1);
    if (last) reading = withText(reading, segmentText(last));
    const pins = [...decoded.matchAll(/!1d(-?\d+(?:\.\d+)?)!2d(-?\d+(?:\.\d+)?)/g)];
    const end = pins.at(-1);
    const point = end ? validPair(Number(end[2]), Number(end[1])) : null;
    if (point) reading = withPoint(reading, point);
  }

  const readsQuery =
    SHORT_HOSTS.test(url.hostname) ||
    /^maps\./i.test(url.hostname) ||
    /^\/(?:maps|search)(?:\/|$)/.test(path);
  if (readsQuery) reading = withText(reading, param("q") ?? param("query"));

  if (reading.lat === null) {
    const centre =
      /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(path) ??
      PAIR.exec(param("ll") ?? param("center") ?? "");
    const point = centre ? validPair(Number(centre[1]), Number(centre[2])) : null;
    if (point) reading = { ...reading, ...point, exact: false };
  }
  return reading;
}

function knowsEnough(reading: LinkReading): boolean {
  return reading.name !== null || (reading.lat !== null && reading.exact);
}

function merge(base: LinkReading, next: LinkReading): LinkReading {
  const out = { ...base };
  if (!out.name && next.name) {
    out.name = next.name;
    out.label = next.label;
  }
  if (next.lat !== null && (out.lat === null || (next.exact && !out.exact))) {
    out.lat = next.lat;
    out.lng = next.lng;
    out.exact = next.exact;
  }
  return out;
}

/**
 * Follows a short or share link one redirect at a time and stops as soon as an address names
 * the place. Only redirects are read (never a page body), only Google's short-link hosts are
 * fetched, and a consent or anti-bot stop is read through its `continue` address instead.
 */
export async function readGoogleLink(
  start: URL,
  fetchImpl: Fetch,
  timeoutMs = 8000,
): Promise<LinkReading> {
  let current = new URL(start.toString());
  let reading = readGoogleUrl(current.toString());
  const seen = new Set([current.toString()]);
  for (let hop = 0; hop < 6 && !knowsEnough(reading) && fetchable(current); hop++) {
    let response: Response;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      response = await fetchImpl(current.toString(), {
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (error) {
      console.warn("google link: no answer", hop, String(error));
      break;
    } finally {
      clearTimeout(timer);
    }
    void response.body?.cancel().catch(() => undefined);
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) {
      console.warn("google link: stopped at", hop, response.status);
      break;
    }
    let next: URL;
    try {
      next = new URL(location, current);
    } catch {
      break;
    }
    if (!isGoogleHost(next) || seen.has(next.toString())) break;
    seen.add(next.toString());
    current = next;
    reading = merge(reading, readGoogleUrl(current.toString()));
  }
  return reading;
}

/** The first web address in pasted text, and the words around it ("Cafe X https://…"). */
export function splitLink(text: string): { url: string; rest: string } | null {
  const match = /https?:\/\/[^\s<>"']+/i.exec(text);
  if (!match) return null;
  let url = match[0].replace(/[.,;!?\]]+$/, "");
  // A closing bracket belongs to the link only when the link opened one: "(see https://…)".
  while (url.endsWith(")") && (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0)) {
    url = url.slice(0, -1);
  }
  const rest = (text.slice(0, match.index) + " " + text.slice(match.index + match[0].length))
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—:|,]+|[\s\-–—:|,]+$/g, "")
    .trim();
  return { url, rest };
}
