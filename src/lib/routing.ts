import type { Coordinates } from "@/lib/model";
import { distanceKm } from "@/lib/places";

/**
 * Route legs between two points, using the free OpenStreetMap routing service.
 * When the service is unreachable the leg falls back to the straight-line distance,
 * which is labelled as such and never given a travel time.
 */

export type Verdict = "walk" | "ride" | "likely-walk" | "likely-ride";

export interface Leg {
  straightKm: number;
  routeKm?: number;
  minutes?: number;
  /** Driving time, fetched only when the leg is too long to walk. */
  carMinutes?: number;
  source: "route" | "straight-line";
  verdict: Verdict;
}

export interface CachedRoute {
  km: number;
  minutes: number;
}

type Profile = "foot" | "car";

const ROUTING_BASE = "https://routing.openstreetmap.de";
const TIMEOUT_MS = 10_000;
const CACHE_KEY = "wayfare:routes";
const CACHE_LIMIT = 300;

export function classifyLeg({
  straightKm,
  routeKm,
  limitKm,
}: {
  straightKm: number;
  routeKm?: number;
  limitKm: number;
}): Verdict {
  if (routeKm !== undefined) return routeKm <= limitKm ? "walk" : "ride";
  return straightKm > limitKm ? "likely-ride" : "likely-walk";
}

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

// One request at a time, so a day with many legs never bursts the free service.
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.catch(() => undefined);
  return run;
}

// Requests already on their way, so two screens asking for the same leg share one fetch.
const inFlight = new Map<string, Promise<CachedRoute>>();

function routeFor(
  from: Coordinates,
  to: Coordinates,
  profile: Profile,
  fetchImpl: typeof fetch,
): Promise<CachedRoute> {
  const key = cacheKey(profile, from, to);
  const cached = readCache()[key];
  if (cached) return Promise.resolve(cached);
  const pending = inFlight.get(key);
  if (pending) return pending;
  const request = enqueue(() => {
    const filled = readCache()[key];
    return filled ? Promise.resolve(filled) : fetchRoute(from, to, profile, fetchImpl);
  })
    .then((result) => {
      writeCache(key, result);
      return result;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

export async function getLeg(
  from: Coordinates,
  to: Coordinates,
  limitKm: number,
  fetchImpl: typeof fetch = fetch,
): Promise<Leg> {
  const straightKm = distanceKm(from, to);
  try {
    const foot = await routeFor(from, to, "foot", fetchImpl);
    const leg: Leg = {
      straightKm,
      routeKm: foot.km,
      minutes: foot.minutes,
      source: "route",
      verdict: classifyLeg({ straightKm, routeKm: foot.km, limitKm }),
    };
    if (leg.verdict === "ride") {
      try {
        leg.carMinutes = (await routeFor(from, to, "car", fetchImpl)).minutes;
      } catch {
        // The walking route is still useful without a driving time.
      }
    }
    return leg;
  } catch {
    return { straightKm, source: "straight-line", verdict: classifyLeg({ straightKm, limitKm }) };
  }
}

export function __resetRoutingForTests() {
  queue = Promise.resolve();
  inFlight.clear();
  memoryCache = null;
}
