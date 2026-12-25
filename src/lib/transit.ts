/**
 * Public transport between two points, from Transitous (transitous.org): a free, volunteer-run
 * service over the timetables that operators publish. Its rules: open-source and non-commercial
 * apps only, light use, asked from the browser, and a visible link to its sources beside the
 * times (`TransitCredit`). It may refuse or stop at any moment, so nothing may depend on it.
 *
 * Checked in December 2026 on 45 cities. Two things shape this file:
 * - Timetables reach a few weeks ahead at best and end without a word: past its last day a city
 *   answers with nothing, or with a slow bus instead of its metro. So a trip further off gets the
 *   same weekday next week, compared with one a few weeks back when that looks poor.
 *   The day itself keeps its own timetable, however slow, unless its trains are missing altogether.
 * - Some places have no timetable, an old one, or one without the metro (`GAPS`). There Wayfare
 *   says so and never guesses a time.
 */
import { addDays } from "@/lib/calendar";
import type { Coordinates } from "@/lib/model";
import { distanceKm } from "@/lib/places";
import { onForget, readSaved, writeSaved } from "@/lib/saved";
import { askInTime, dateIn } from "@/lib/weather";
import { clockIn, momentIn } from "@/lib/zoned-time";

export const TRANSIT_SOURCES_URL = "https://transitous.org/sources/";
const PLAN_URL = "https://api.transitous.org/api/v6/plan";

export type Vehicle = "train" | "metro" | "tram" | "bus" | "ferry" | "cable car" | "plane";

export interface RideStep {
  vehicle: Vehicle;
  /** The line's sign: "G", "173". Null when the timetable only has a train number. */
  code: string | null;
  /** "Ginza Line", when the timetable has a name for it. */
  name: string | null;
  towards: string | null;
  /** "#ff9500" */
  colour: string | null;
  from: string;
  to: string;
  minutes: number;
  /** Stops until getting off. */
  stops: number;
  /** Minutes between reaching the platform and leaving. */
  wait: number;
  leaves: string;
  arrives: string;
  /** Where it calls, for drawing it: latitude, longitude. */
  path: [number, number][];
}

export interface WalkStep {
  walk: number;
  /** The station or stop it leads to; null for the place itself. */
  to: string | null;
}

export type Step = WalkStep | RideStep;

export const isRide = (step: Step): step is RideStep => "vehicle" in step;

export interface TransitRoute {
  /** Its lines in order, "Z>G": the same for the same way on another day. */
  key: string;
  /** Door to door. */
  minutes: number;
  changes: number;
  walkMinutes: number;
  /** The longest single walk in it. */
  longestWalk: number;
  leaves: string;
  arrives: string;
  /** Minutes with nothing running before it (or after it, when arriving by a time). */
  slack: number;
  steps: Step[];
}

export interface Timetable {
  /** Best first; empty when it has no way, or knows nothing here. */
  routes: TransitRoute[];
  /** The day it's for, YYYY-MM-DD. */
  date: string;
  /** That is the day of travel itself, not a day like it. */
  exact: boolean;
  askedAt: number;
  /** It looked poor, and the same weekday three weeks before has been asked about too. */
  compared?: boolean;
  /** The day's own timetable has no trains here, so an earlier one stands in for it. */
  standIn?: boolean;
  /** An older copy, shown because the service couldn't be reached. Never saved like this. */
  stale?: boolean;
  /** The pin is away from any street (inside a mall, say), so its walks are straight lines. */
  roughWalks?: boolean;
  /** Why there is nothing to show though it does know the area. */
  why?: "late" | "slower-than-walking";
  /** Trains do run then, only no quicker than walking. */
  hasTrains?: boolean;
}

/** A route as a trip keeps it: its lines by their signs, and in words. */
export interface SavedRoute {
  route: string;
  lines?: string | undefined;
}

export interface TransitAsk {
  from: Coordinates;
  to: Coordinates;
  /** The day of travel, if known. */
  date: string | null;
  /** "HH:MM" to leave at, or to be there by. */
  time: string;
  arrive: boolean;
  zone: string;
  /** The zone may be an hour off, so not even the day itself gives clock times to rely on. */
  zoneGuessed?: boolean;
  /** Above this many minutes the answer looks poor, so another day is worth asking about. */
  poorAbove?: number;
  /** The clocks differ at the two ends: the zone "leave at" is meant in. */
  leaveZone?: string;
  /** The route in the plan: kept, even when three others are less bother. */
  wanted?: SavedRoute;
}

// ---------- known gaps ----------

/** Countries it has no city timetable for, or one too old to trust. No request is made. */
const NO_TIMETABLE: ReadonlySet<string> = new Set([
  "CN", // national rail only
  "SG", // from 2021 and 2024: the newest line and stations are missing
  "VN",
  "PH",
  "IN",
  "AE",
]);

export interface Gap {
  what: string;
  /** An answer with one of these does have it after all: timetables come and go. */
  vehicles: Vehicle[];
}

/** Cities whose timetable often leaves something out, so a poor answer says little. */
const GAPS: ({ city: string; lat: number; lng: number } & Gap)[] = [
  { city: "Barcelona", lat: 41.387, lng: 2.17, what: "the metro", vehicles: ["metro"] },
  { city: "Madrid", lat: 40.417, lng: -3.703, what: "the metro", vehicles: ["metro"] },
  { city: "Jakarta", lat: -6.2, lng: 106.82, what: "the MRT", vehicles: ["metro"] },
  { city: "Istanbul", lat: 41.03, lng: 28.98, what: "the metro", vehicles: ["metro", "tram"] },
  { city: "Kyoto", lat: 35.005, lng: 135.765, what: "city buses", vehicles: ["bus"] },
];

export const hasTimetable = (countryCode: string | undefined) =>
  !countryCode || !NO_TIMETABLE.has(countryCode);

export function gapAt(at: Coordinates): Gap | null {
  return GAPS.find((gap) => distanceKm(gap, at) < 25) ?? null;
}

/** What these times leave out, such as "the metro", so there may be a faster way. */
export function missingFrom(gap: Gap | null, routes: TransitRoute[]): string | null {
  const has = routes.some((r) =>
    r.steps.some((s) => isRide(s) && gap?.vehicles.includes(s.vehicle)),
  );
  return gap && !has ? gap.what : null;
}

// ---------- reading an answer ----------

interface ApiPlace {
  name?: string;
  lat?: number;
  lon?: number;
}

interface ApiLeg {
  mode?: string;
  from?: ApiPlace;
  to?: ApiPlace;
  startTime?: string;
  endTime?: string;
  displayName?: string;
  routeShortName?: string;
  routeLongName?: string;
  routeColor?: string;
  headsign?: string;
  agencyName?: string;
  cancelled?: boolean;
  intermediateStops?: ApiPlace[];
}

interface ApiItinerary {
  startTime?: string;
  endTime?: string;
  legs?: ApiLeg[];
}

const VEHICLES: Record<string, Vehicle> = {
  RAIL: "train",
  HIGHSPEED_RAIL: "train",
  LONG_DISTANCE: "train",
  NIGHT_RAIL: "train",
  REGIONAL_RAIL: "train",
  REGIONAL_FAST_RAIL: "train",
  SUBURBAN: "train",
  SUBWAY: "metro",
  METRO: "metro",
  TRAM: "tram",
  BUS: "bus",
  COACH: "bus",
  FERRY: "ferry",
  AIRPLANE: "plane",
  FUNICULAR: "cable car",
  AERIAL_LIFT: "cable car",
  CABLE_CAR: "cable car",
};

/** Where timetables file something else under trams: Korea its city buses, Malaysia the KTM. */
const TRAMS: Record<string, Vehicle> = { "Asia/Seoul": "bus", "Asia/Kuala_Lumpur": "train" };

/** "BTS สยาม;BTS Siam" → "BTS Siam": some timetables give each name in two languages. */
function readable(text: string | undefined): string {
  const parts = (text ?? "")
    .normalize("NFKC")
    .split(";")
    .map((p) => p.trim());
  const latin = parts.find((p) => /[A-Za-z]/.test(p) && !/[^\p{Script=Latin}\P{L}]/u.test(p));
  return latin ?? parts[0] ?? "";
}

/** `readable`, minus the capitals of Japan's railways: "SHIN-IMAMIYA" → "Shin-Imamiya". */
function nameIn(zone: string, text: string | undefined): string {
  const name = readable(text);
  return zone === "Asia/Tokyo" && /^[A-Z][A-Z' -]+$/.test(name)
    ? name.toLowerCase().replace(/(^|[ -])[a-z]/g, (letter) => letter.toUpperCase())
    : name;
}

function lineOf(leg: ApiLeg, vehicle: Vehicle, zone: string): Pick<RideStep, "code" | "name"> {
  const agency = readable(leg.agencyName);
  let code: string | null = readable(leg.displayName || leg.routeShortName);
  // "서울3호선" is Seoul's line 3.
  const korean = /(\d+)호선/.exec(code);
  if (korean) code = korean[1]!;
  // A number for one train ("7220811", "E快速201号") is no line anybody could look for.
  if (/^\d{5,}$/.test(code) || code.endsWith("号") || code.length > 24) code = null;
  // "260往陽明山" is bus 260.
  code = code && (/^([A-Z0-9]+)[^\x20-\x7e]/.exec(code)?.[1] ?? code);
  let name: string | null = readable(leg.routeLongName).replace(/\s*\(.*\)$/, "");
  // Buses put their two ends here, some timetables a formula; only a line's own name is of use.
  if (vehicle === "bus" || !/[A-Za-z]/.test(name) || /[<>~]| - |['"]/.test(name)) name = null;
  else if (name.startsWith("Tokyo Metro ")) name = name.slice(12);
  // Not when that leaves only "Line", as for the Yurikamome.
  else if (
    agency &&
    name.startsWith(`${agency} `) &&
    !/^line$/i.test(name.slice(agency.length + 1))
  )
    name = name.slice(agency.length + 1);
  if (!name && korean && zone === "Asia/Seoul") name = `Line ${korean[1]}`;
  return { code: code || null, name: name && name.length <= 32 ? name : null };
}

function colourOf(value: string | undefined): string | null {
  return value && /^#?[0-9a-f]{6}$/i.test(value)
    ? `#${value.replace("#", "").toLowerCase()}`
    : null;
}

/** Timetable mistakes: a bus across town in four minutes. Speeds nothing on that road reaches. */
function tooFast(vehicle: Vehicle, km: number, minutes: number): boolean {
  if (vehicle === "plane" || km < 0.8) return false;
  const speed = km / (Math.max(minutes, 0.5) / 60);
  if (vehicle === "bus") return speed > (km < 15 ? 60 : 100);
  if (vehicle === "train") return speed > 330;
  return speed > 110;
}

const MINUTE = 60_000;
const at = (iso: string | undefined) => (iso ? Date.parse(iso) : NaN);
const spot = (p: ApiPlace | undefined): [number, number] | null =>
  typeof p?.lat === "number" && typeof p.lon === "number"
    ? [Number(p.lat.toFixed(4)), Number(p.lon.toFixed(4))]
    : null;

const MOST_POINTS = 40;
function thinned(path: [number, number][]): [number, number][] {
  if (path.length <= MOST_POINTS) return path;
  const every = (path.length - 1) / (MOST_POINTS - 1);
  return Array.from({ length: MOST_POINTS }, (_, i) => path[Math.round(i * every)]!);
}

/** One way of the answer in our own words, or null when it can't be right. */
export function readItinerary(itinerary: ApiItinerary, zone: string): TransitRoute | null {
  const start = at(itinerary.startTime);
  const end = at(itinerary.endTime);
  const legs = itinerary.legs ?? [];
  if (!(end > start) || !legs.length) return null;
  // Whole minutes counted from the start, so the steps add up to the total.
  const minute = (time: number) => Math.round((time - start) / MINUTE);
  const steps: Step[] = [];
  let reached = 0;
  for (const [i, leg] of legs.entries()) {
    const [from, to] = [at(leg.startTime), at(leg.endTime)];
    // A walk from a pin inside a building comes back "cancelled" too; only a ride can be.
    if (!(to >= from) || (leg.cancelled && leg.mode !== "WALK")) return null;
    const minutes = minute(to) - minute(from);
    if (leg.mode === "WALK") {
      const last = steps.at(-1);
      const lead = i === legs.length - 1 ? null : nameIn(zone, leg.to?.name);
      if (last && !isRide(last)) {
        last.walk += minutes;
        last.to = lead;
      } else if (minutes > 0) steps.push({ walk: minutes, to: lead });
      reached = minute(to);
      continue;
    }
    const vehicle = (leg.mode === "TRAM" && TRAMS[zone]) || VEHICLES[leg.mode ?? ""];
    const [a, b] = [spot(leg.from), spot(leg.to)];
    if (!vehicle || !a || !b) return null;
    const km = distanceKm({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] });
    if (tooFast(vehicle, km, (to - from) / MINUTE)) return null;
    const between = leg.intermediateStops ?? [];
    const towards = nameIn(zone, leg.headsign)
      .replace(/^\([^)]*\)\s*/, "")
      // Kuala Lumpur names both ends; the platform's sign has only the last stop.
      .replace(/^From .+ to (?=\S)/, "");
    steps.push({
      vehicle,
      ...lineOf(leg, vehicle, zone),
      towards: towards && towards.length <= 60 ? towards : null,
      colour: colourOf(leg.routeColor),
      from: nameIn(zone, leg.from?.name),
      to: nameIn(zone, leg.to?.name),
      minutes,
      stops: between.length + 1,
      wait: minute(from) - reached,
      leaves: clockIn(zone, new Date(from)),
      arrives: clockIn(zone, new Date(to)),
      path: thinned([a, ...between.map(spot).filter((p) => p !== null), b]),
    });
    reached = minute(to);
  }
  const rides = steps.filter(isRide);
  if (!rides.length) return null;
  const walks = steps.filter((s): s is WalkStep => !isRide(s)).map((s) => s.walk);
  return {
    key: rides.map(lineKey).join(">").slice(0, 200),
    minutes: minute(end),
    changes: rides.length - 1,
    walkMinutes: walks.reduce((sum, w) => sum + w, 0),
    longestWalk: Math.max(0, ...walks),
    leaves: clockIn(zone, new Date(start)),
    arrives: clockIn(zone, new Date(end)),
    slack: 0,
    steps,
  };
}

const lineKey = (ride: RideStep) => ride.code ?? ride.name ?? `${ride.vehicle} ${ride.from}`;

/** What to call a ride: "Ginza Line", "Metro 2", "Bus 173", "Train towards Nara". */
export function rideName({ vehicle, code, name, towards }: RideStep): string {
  const kind = vehicle[0]!.toUpperCase() + vehicle.slice(1);
  if (name && (/\bline\b/i.test(name) || !code)) return name;
  if (code) return vehicle === "bus" || code.length <= 4 ? `${kind} ${code}` : code;
  return towards ? `${kind} towards ${towards}` : kind;
}

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** "Toei Ōedo Line" and "Oedo Line": the same one, with and without its company's name. */
const sameLine = (a: string, b: string) => a === b || a.endsWith(` ${b}`) || b.endsWith(` ${a}`);

/**
 * The saved route among those found: by its lines' signs, else by their names. Several timetables
 * cover one city, and they don't sign or spell a line alike.
 */
export function findRoute(routes: TransitRoute[], saved: SavedRoute): TransitRoute | null {
  const names = saved.lines?.split(", ").map(plain) ?? [];
  const alike = (route: TransitRoute) => {
    const found = route.steps.filter(isRide).map((ride) => plain(rideName(ride)));
    return found.length === names.length && found.every((name, i) => sameLine(name, names[i]!));
  };
  return routes.find((r) => r.key === saved.route) ?? routes.find(alike) ?? null;
}

/** A change feels like about this many minutes more (published figures run from 2 to 10). */
const PER_CHANGE = 6;
/** Longer than this without anything running, and it doesn't run at that hour. */
const NOTHING_RUNS = 75;
const MOST_ROUTES = 3;

/** Time from asking to arriving, a wait for a rare bus and the bother of changing included. */
export function effort(route: Pick<TransitRoute, "minutes" | "changes" | "slack">): number {
  return route.minutes + PER_CHANGE * route.changes + Math.max(0, route.slack - 10);
}

/** The answer's best few ways, each by other lines. */
export function readPlan(
  answer: { itineraries?: ApiItinerary[] },
  ask: Pick<TransitAsk, "from" | "to" | "arrive" | "zone" | "wanted">,
  asked: Date,
): Pick<Timetable, "routes" | "why" | "hasTrains"> {
  if (!Array.isArray(answer.itineraries)) throw new Error("bad response");
  const found: TransitRoute[] = [];
  for (const itinerary of answer.itineraries) {
    const route = readItinerary(itinerary, ask.zone);
    if (!route) continue;
    const gap = ask.arrive
      ? asked.getTime() - at(itinerary.endTime)
      : at(itinerary.startTime) - asked.getTime();
    found.push({ ...route, slack: Math.max(0, Math.round(gap / MINUTE)) });
  }
  if (!found.length) return { routes: [] };
  const running = found.filter((r) => r.slack <= NOTHING_RUNS);
  if (!running.length) return { routes: [], why: "late" };
  const onFoot = walkingMinutes(distanceKm(ask.from, ask.to));
  const useful = running.filter((r) => r.minutes < onFoot);
  if (!useful.length)
    return {
      routes: [],
      why: "slower-than-walking",
      ...(railsOf(running).length ? { hasTrains: true } : {}),
    };
  useful.sort((a, b) => effort(a) - effort(b));
  const routes = useful.filter((r, i) => useful.findIndex((o) => o.key === r.key) === i);
  // A way that's much more bother than the best one is only clutter.
  const limit = Math.max(effort(routes[0]!) * 1.6, effort(routes[0]!) + 15);
  const few = routes.filter((r) => effort(r) <= limit).slice(0, MOST_ROUTES);
  const wanted = ask.wanted && findRoute(routes, ask.wanted);
  if (wanted && !few.includes(wanted)) few.push(wanted);
  return { routes: few };
}

/** Walking a straight-line distance by street: about a quarter further, at 4.5 km/h. */
export function walkingMinutes(straightKm: number): number {
  return Math.round(((straightKm * 1.25) / 4.5) * 60);
}

// ---------- which day to ask about ----------

const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

/** Trains run as on a Sunday or not at all: no day to call typical. */
const isHoliday = (iso: string) => /-(12-25|01-01)$/.test(iso);

/**
 * The days to ask about, best first: the day itself when it's within a week, else the same weekday
 * within the next seven days; then that weekday three weeks before, for timetables that just ended.
 */
export function daysToAsk(date: string | null, today: string): string[] {
  const ahead = (day: number) => {
    for (let i = 1; i <= 7; i++) if (weekday(addDays(today, i)) === day) return addDays(today, i);
    return addDays(today, 7);
  };
  const itself = !!date && date >= today && date <= addDays(today, 6);
  let first = itself ? date : ahead(date ? weekday(date) : 3);
  while (!itself && isHoliday(first)) first = addDays(first, 7);
  let before = addDays(first, -21);
  while (isHoliday(before)) before = addDays(before, -7);
  return [first, before];
}

/** On a day that only stands in for the real one, one daytime answer serves the whole day. */
const DAYTIME = "11:00";
export function timeToAsk(time: string, exact: boolean): string {
  if (exact) return time;
  if (time >= "07:00" && time < "21:00") return DAYTIME;
  return `${time.slice(0, 3)}${time.slice(3) < "30" ? "00" : "30"}`;
}

// ---------- the device's copies ----------

const CACHE_KEY = "wayfare:transit";
const CACHE_LIMIT = 80;
const DAY = 86_400_000;
let kept: Record<string, Timetable> | null = null;

function readCache(): Record<string, Timetable> {
  if (kept) return kept;
  kept = {};
  try {
    const parsed: unknown = JSON.parse(readSaved(CACHE_KEY) ?? "{}");
    if (parsed && typeof parsed === "object")
      for (const [key, value] of Object.entries(parsed as Record<string, Timetable>))
        if (Array.isArray(value?.routes) && typeof value.askedAt === "number") kept[key] = value;
  } catch {
    // ignore a damaged copy
  }
  return kept;
}

/** Answers that start from where this phone is, never written down: see `passing` in routing.ts. */
const passing = new Map<string, Timetable>();
let era = 0;

onForget(() => {
  kept = null;
  passing.clear();
  era += 1;
});

const copyOf = (key: string) => readCache()[key] ?? passing.get(key);

function writeCache(key: string, timetable: Timetable) {
  const cache = readCache();
  delete cache[key];
  cache[key] = timetable;
  const keys = Object.keys(cache);
  for (const old of keys.slice(0, Math.max(0, keys.length - CACHE_LIMIT))) delete cache[old];
  writeSaved(CACHE_KEY, JSON.stringify(cache));
}

/** The day itself is asked about again after two days; a typical weekday lasts three weeks. */
const freshFor = (exact: boolean, { routes }: Timetable) =>
  (exact ? 2 : routes.length ? 21 : 4) * DAY;

// ---------- asking ----------

/** Transitous allows 20 a minute and 3 at once for each person. */
const A_MINUTE = 15;
const AT_ONCE = 2;
const PAUSE = 2 * MINUTE;
let recent: number[] = [];
let pausedUntil = 0;
let active = 0;
const waiting: (() => void)[] = [];

async function inTurn<T>(task: () => Promise<T>): Promise<T> {
  if (active >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else active += 1;
  try {
    return await task();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active -= 1;
  }
}

interface ApiAnswer {
  itineraries?: ApiItinerary[];
  /** How many stops it found near each end. */
  debugOutput?: { n_start_offsets?: number; n_dest_offsets?: number };
}

/** It found no stop to start from or to get off at: the pin may be inside a big building. */
const noStops = ({ itineraries, debugOutput }: ApiAnswer) =>
  !itineraries?.length && (debugOutput?.n_start_offsets === 0 || debugOutput?.n_dest_offsets === 0);
/** Metres around such a pin to look for stops, as the crow flies. */
const WIDER = 900;

async function plan(
  ask: TransitAsk,
  day: string,
  time: string,
  { exact = false, wider = false }: { exact?: boolean; wider?: boolean } = {},
): Promise<Timetable> {
  const now = Date.now();
  if (now < pausedUntil) throw new Error("paused");
  recent = recent.filter((t) => now - t < MINUTE);
  if (recent.length >= A_MINUTE) {
    await new Promise((resolve) => setTimeout(resolve, recent[0]! + MINUTE - now));
    return plan(ask, day, time, { exact, wider });
  }
  recent.push(now);
  const asked = momentIn((!ask.arrive && ask.leaveZone) || ask.zone, day, time);
  const point = (c: Coordinates) => `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
  const url =
    `${PLAN_URL}?fromPlace=${point(ask.from)}&toPlace=${point(ask.to)}` +
    `&time=${asked.toISOString().slice(0, 19)}Z${ask.arrive ? "&arriveBy=true" : ""}` +
    "&timetableView=false&detailedLegs=false&directModes=&language=en" +
    (wider ? `&radius=${WIDER}` : "");
  let answer: ApiAnswer;
  try {
    answer = await askInTime(url, 15, async (response) => {
      // Asked too often, or having trouble: leave it alone for a while.
      if (response.status === 429 || response.status >= 500) pausedUntil = Date.now() + PAUSE;
      if (!response.ok) throw new Error(String(response.status));
      return (await response.json()) as ApiAnswer;
    });
  } catch (error) {
    // Gone altogether: the other legs of the day needn't each find out for themselves.
    if (error instanceof TypeError || (error as Error).name === "AbortError")
      pausedUntil = Math.max(pausedUntil, Date.now() + PAUSE / 4);
    throw error;
  }
  if (!wider && noStops(answer)) return plan(ask, day, time, { exact, wider: true });
  const found: Timetable = { ...readPlan(answer, ask, asked), date: day, exact, askedAt: now };
  if (wider) found.roughWalks = true;
  // No stop anywhere near, so no other day has one either.
  if (wider && noStops(answer)) found.compared = true;
  return found;
}

const running = new Map<string, Promise<Timetable | null>>();

function keysFor(ask: TransitAsk, today: string) {
  const point = (c: Coordinates) => `${c.lat.toFixed(4)},${c.lng.toFixed(4)}`;
  const [first, before] = daysToAsk(ask.date, today) as [string, string];
  const exact = first === ask.date && !ask.zoneGuessed;
  const journey = `${point(ask.from)}>${point(ask.to)}`;
  const typical = timeToAsk(ask.time, false);
  // In the daytime, leaving or arriving makes no difference to a typical day.
  const way = (time: string) => `${time}${ask.arrive && time !== DAYTIME ? "a" : "d"}`;
  const usual = `${journey}@${ask.date ? weekday(ask.date) : "any"}@${way(typical)}`;
  const itself = `${journey}@${ask.date}@${ask.time}${ask.arrive ? "a" : "d"}`;
  return { key: exact ? itself : usual, itself, usual, first, before, exact, typical };
}

/**
 * The copy on the device, however old: its `date` says what it's based on. The day's own comes
 * first, also once that day is over.
 */
export function savedTimetable(ask: TransitAsk, now = Date.now()): Timetable | null {
  const { itself, usual } = keysFor(ask, dateIn(ask.zone, new Date(now)));
  return copyOf(itself) ?? copyOf(usual) ?? null;
}

/** The same copy, when that's all there is because nobody could be asked. */
function olderCopy(ask: TransitAsk, now: number): Timetable | null {
  const saved = savedTimetable(ask, now);
  return saved && { ...saved, stale: true };
}

const RAILS: ReadonlySet<Vehicle> = new Set(["train", "metro", "tram"]);
const railsOf = (routes: TransitRoute[]) =>
  routes.flatMap((r) =>
    r.steps.flatMap((s) => (isRide(s) && RAILS.has(s.vehicle) ? s.vehicle : [])),
  );

/**
 * Nothing, or much slower than it should be. Not when it only stopped running for the night. The
 * day's own timetable is slow for a reason (a holiday, works on the line, a bus an hour), so there
 * it takes more: no trains at all, as when a city's metro drops out of the timetable.
 */
function looksPoor(
  { routes, why, exact, hasTrains }: Timetable,
  { poorAbove = Infinity }: TransitAsk,
): boolean {
  if (why === "late" || (exact && (hasTrains || railsOf(routes).length > 0))) return false;
  return !routes[0] || routes[0].minutes > poorAbove;
}

/** Without the wait: an earlier day's bus may suit the hour better and still be the same bus. */
const leastBother = ({ routes }: Timetable) =>
  Math.min(...routes.map((r) => effort({ ...r, slack: 0 })));

/** Whether an earlier day's timetable says more than the one that was asked for. */
function isBetter(earlier: Timetable, found: Timetable): boolean {
  const [best] = earlier.routes;
  if (!best) return false;
  if (!found.routes.length && !found.why) return true;
  if (found.routes.some((r) => r.key === best.key)) return false;
  if (leastBother(earlier) + 5 >= leastBother(found)) return false;
  return !found.exact || railsOf([best]).some((v) => !railsOf(found.routes).includes(v));
}

interface AskOptions {
  now?: number;
  /** Somebody insists: ask again, whatever is saved. */
  force?: boolean;
  /** False for a way that starts from the phone's own location. */
  keep?: boolean;
}

/**
 * How to go by public transport, or null when nobody could be asked and nothing is saved. An empty
 * list means it has no timetable for this, which is not the same as there being no way.
 */
export function getTimetable(
  ask: TransitAsk,
  { now = Date.now(), force = false, keep = true }: AskOptions = {},
): Promise<Timetable | null> {
  const today = dateIn(ask.zone, new Date(now));
  const { key, itself, first, before, exact, typical } = keysFor(ask, today);
  // On the way home after midnight: that evening's own timetable, if it's still here.
  const evening = ask.date && ask.date < today ? copyOf(itself) : undefined;
  if (evening) return Promise.resolve(evening);
  const saved = copyOf(key);
  const fresh = !!saved && !force && now - saved.askedAt < freshFor(exact, saved);
  if (fresh && (saved.compared || !looksPoor(saved, ask))) return Promise.resolve(saved);
  const already = running.get(key);
  if (already) return already;
  if (force) pausedUntil = 0;
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return Promise.resolve(olderCopy(ask, now));
  const typicalAsk = { ...ask, arrive: ask.arrive && typical !== DAYTIME };
  // For the day itself its own hour, also on an earlier day: like is compared with like.
  const asking = (day: string) =>
    exact ? ([ask, day, ask.time] as const) : ([typicalAsk, day, typical] as const);
  const started = era;
  const job = inTurn(async () => {
    try {
      let best = fresh ? saved : await plan(...asking(first), { exact });
      if (!best.compared && looksPoor(best, ask)) {
        // Without an answer it stays uncompared, and the next visit tries this part again.
        const wider = best.roughWalks ?? false;
        const earlier = await plan(...asking(before), { wider }).catch(() => null);
        if (earlier && isBetter(earlier, best))
          best = exact ? { ...earlier, standIn: true } : earlier;
        if (earlier) best = { ...best, compared: true };
      }
      if (started === era) {
        if (keep) writeCache(key, best);
        else passing.set(key, best);
      }
      return best;
    } catch {
      return olderCopy(ask, now);
    } finally {
      running.delete(key);
    }
  });
  running.set(key, job);
  return job;
}

/** Starts afresh, as a new page would. */
export function __resetTransitForTests() {
  kept = null;
  passing.clear();
  recent = [];
  pausedUntil = 0;
  running.clear();
}
