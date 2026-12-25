import type { Coordinates } from "@/lib/model";
import { onForget } from "@/lib/saved";

/**
 * Walking and driving between two points, from the free OpenStreetMap routing service
 * (routing.openstreetmap.de, run by FOSSGIS). It allows one request a second and no heavy use, so
 * requests go one by one, a second apart, and every answer is kept on the device. Its driving
 * times know nothing about traffic: show them only through `driveRange` in `travel.ts`.
 */

export interface CachedRoute {
  km: number;
  minutes: number;
}

type Profile = "foot" | "car";

const ROUTING_BASE = "https://routing.openstreetmap.de";
const TIMEOUT_MS = 10_000;
const SPACING_MS = 1_000;
const CACHE_KEY = "wayfare:routes";
const CACHE_LIMIT = 300;

export async function fetchRoute(
  from: Coordinates,
  to: Coordinates,
  profile: Profile,
  fetchImpl: typeof fetch = fetch,
): Promise<CachedRoute> {
  const url = `${ROUTING_BASE}/routed-${profile}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Routing service returned ${response.status}`);
    const data = (await response.json()) as {
      routes?: Array<{ distance?: number; duration?: number }>;
    };
    const route = data.routes?.[0];
    if (
      !route ||
      typeof route.distance !== "number" ||
      typeof route.duration !== "number" ||
      !Number.isFinite(route.distance) ||
      !Number.isFinite(route.duration)
    ) {
      throw new Error("No route returned");
    }
    return {
      km: Math.round(route.distance / 10) / 100,
      minutes: Math.max(1, Math.round(route.duration / 60)),
    };
  } finally {
    clearTimeout(timer);
  }
}

// ---------- device cache (last 300 routes) ----------

let memoryCache: Record<string, CachedRoute> | null = null;

function readCache(): Record<string, CachedRoute> {
  if (memoryCache) return memoryCache;
  memoryCache = {};
  if (typeof window === "undefined") return memoryCache;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") memoryCache = parsed as Record<string, CachedRoute>;
  } catch {
    // ignore a damaged cache
  }
  return memoryCache;
}

/**
 * Answers that start from where this phone is. They stay in memory: kept on the device, they'd be a
 * list of where somebody has been.
 */
const passing = new Map<string, CachedRoute>();
/** Counts sign-outs, so an answer still on its way then isn't written for the next person. */
let era = 0;

onForget(() => {
  memoryCache = null;
  passing.clear();
  era += 1;
});

function writeCache(key: string, route: CachedRoute) {
  const cache = readCache();
  delete cache[key];
  cache[key] = route;
  const keys = Object.keys(cache);
  for (const old of keys.slice(0, Math.max(0, keys.length - CACHE_LIMIT))) delete cache[old];
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // storage full: the in-memory copy still helps this visit
  }
}

export function cacheKey(profile: Profile, from: Coordinates, to: Coordinates): string {
  const point = (c: Coordinates) => `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
  return `${profile}:${point(from)}>${point(to)}`;
}

// One request at a time and a second apart, so a day with many legs keeps to the service's rule.
let queue: Promise<unknown> = Promise.resolve();
let lastStart = -Infinity;
let spacing = SPACING_MS;

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const inTurn = async () => {
    const wait = lastStart + spacing - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastStart = Date.now();
    return task();
  };
  const run = queue.then(inTurn, inTurn);
  queue = run.catch(() => undefined);
  return run;
}

// Requests already on their way, so two screens asking for the same leg share one fetch.
const inFlight = new Map<string, Promise<CachedRoute>>();

function routeFor(
  from: Coordinates,
  to: Coordinates,
  profile: Profile,
  { fetchImpl = fetch, keep = true }: RouteOptions,
): Promise<CachedRoute> {
  const key = cacheKey(profile, from, to);
  const cached = readCache()[key] ?? passing.get(key);
  if (cached) return Promise.resolve(cached);
  const pending = inFlight.get(key);
  if (pending) return pending;
  // Known to be offline: say so at once instead of taking a turn for each leg.
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return Promise.reject(new TypeError("offline"));
  const started = era;
  const request = enqueue(() => {
    const filled = readCache()[key];
    return filled ? Promise.resolve(filled) : fetchRoute(from, to, profile, fetchImpl);
  })
    .then((result) => {
      if (started === era) {
        if (keep) writeCache(key, result);
        else passing.set(key, result);
      }
      return result;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

interface RouteOptions {
  fetchImpl?: typeof fetch;
  /** False for a way that starts from the phone's own location. */
  keep?: boolean;
}

/** The walk or the drive, or null when the service can't be reached or knows no way. */
async function routeOrNull(
  from: Coordinates,
  to: Coordinates,
  profile: Profile,
  options: RouteOptions,
): Promise<CachedRoute | null> {
  try {
    return await routeFor(from, to, profile, options);
  } catch {
    return null;
  }
}

export const getWalk = (from: Coordinates, to: Coordinates, options: RouteOptions = {}) =>
  routeOrNull(from, to, "foot", options);

export const getDrive = (from: Coordinates, to: Coordinates, options: RouteOptions = {}) =>
  routeOrNull(from, to, "car", options);

/** Starts afresh, as a new page would. Tests don't wait a second between requests. */
export function __resetRoutingForTests(gap = 0) {
  queue = Promise.resolve();
  lastStart = -Infinity;
  spacing = gap;
  inFlight.clear();
  passing.clear();
  memoryCache = null;
}
