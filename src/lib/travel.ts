/**
 * How to get from one stop to the next: what each way costs in time, and which one the plan
 * suggests. The numbers marked "ours" are judgement, not facts; they live here to be tuned.
 */
import { addDays } from "@/lib/calendar";
import type { Coordinates, Ride, TravelChoice, TravelMode } from "@/lib/model";
import { distanceKm, GRAB_COUNTRIES } from "@/lib/places";
import type { CachedRoute } from "@/lib/routing";
import {
  effort,
  findRoute,
  isRide,
  missingFrom,
  rideName,
  type Gap,
  type Timetable,
  type TransitRoute,
} from "@/lib/transit";

export interface Range {
  low: number;
  high: number;
}

export const middle = ({ low, high }: Range) => (low + high) / 2;

/** Beyond this it's a journey between cities: nobody takes a taxi there without meaning to. */
export const JOURNEY_KM = 100;
/** Beyond this it's a flight; no service is asked. */
export const FLIGHT_KM = 1000;

/** Up to this far, a walk past somebody's limit is still worth telling them about (ours). */
const MAYBE_WALK_KM = 2;

const between = (t: number, from: number, to: number) => from + (to - from) * t;
const share = (value: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (value - from) / (to - from)));
const nearest5 = (minutes: number) => Math.max(5, Math.round(minutes / 5) * 5);

/**
 * A drive in ordinary traffic, from the empty-road time. City streets take about 1.3 to 2.2 times
 * as long, a motorway less and an open road hardly longer, so the factor falls with distance and
 * never jumps. By day the slow end is no faster than a big city's usual pace, however empty the
 * service thinks its motorway is. A few minutes are for getting a taxi or parking. Ours, checked
 * against published averages in Asia.
 */
export function driveRange({ km, minutes }: CachedRoute, time: string | null = null): Range {
  const far = share(km, 5, 50);
  const open = share(km, 50, 200);
  const night = time !== null && (time >= "22:00" || time < "06:00");
  const slow = night ? between(far, 1.6, 1.3) - 0.15 * open : between(far, 2.2, 1.5) - 0.3 * open;
  const low = nearest5(minutes * (between(far, 1.3, 1.1) - 0.1 * open) + 3);
  const cityPace = night ? 0 : (km / (18 + 0.6 * km)) * 60;
  return { low, high: Math.max(low + 5, nearest5(Math.max(minutes * slow, cityPace) + 8)) };
}

/** What the services said about one hop. Undefined: still asking. Null: couldn't be reached. */
export interface HopTimes {
  walk?: CachedRoute | null;
  drive?: CachedRoute | null;
  timetable?: Timetable | null;
}

export interface Hop {
  /** The stop it leads to. */
  toStopId: string;
  /** The stop before, or null from the day's starting point. */
  fromStopId: string | null;
  from: { coords: Coordinates; label: string };
  to: { coords: Coordinates; label: string };
  /** It starts from where this phone is: that is nobody else's business, so nothing is saved. */
  fromHere: boolean;
  choice: TravelChoice | null;
  /** When to be at the next stop, "HH:MM". */
  time: string | null;
  /** When they reach the stop before. */
  timeBefore: string | null;
  /** The last time planned before this stop, and whether a night out is past midnight by then. */
  since: { time: string; nextDay: boolean } | null;
  /** The day in the plan. */
  dayDate: string | null;
  /** The date of `when`: the next one after midnight. */
  date: string | null;
  /**
   * What to ask a timetable: be there by the stop's time, or leave the one before at its time.
   * `guess`: neither has one, so it's only about the hour they may be out.
   */
  when: { time: string; arrive: boolean; guess?: boolean };
  /** A note stands between the two, such as the flight. */
  noted: boolean;
  zone: string;
  /** The zone they leave from. */
  zoneBefore: string;
  /** The zone is only worked out from the longitude, so clock times could be an hour off. */
  zoneGuessed: boolean;
  /** The city it's in: its forecast names the zone. */
  city: Coordinates | null;
  /** The clocks differ between the two, so their times can't simply be subtracted. */
  clocksDiffer: boolean;
  /** The day is over: show what was planned, ask for nothing new. */
  past: boolean;
  countryCode: string | undefined;
  /** False where Wayfare knows no timetable, so none is asked for. */
  timetabled: boolean;
  /** What the timetable often leaves out here, such as the metro. */
  gap: Gap | null;
}

/** Points this close are the same place: a pin moved a little, not another branch. */
const SAME_PLACE_KM = 0.25;

/** The choice saved for exactly this journey, if there is one. */
export function choiceFor(
  travel: TravelChoice | null | undefined,
  from: Coordinates,
  to: Coordinates,
): TravelChoice | null {
  if (!travel) return null;
  const same = (a: Coordinates, b: Coordinates) => distanceKm(a, b) <= SAME_PLACE_KM;
  return same(travel.from, from) && same(travel.to, to) ? travel : null;
}

export interface Way {
  /** Null while nothing can be suggested: the traveller has to pick. */
  mode: TravelMode | null;
  /** Who says so: somebody on the trip, the day's setting, or the plan. */
  by: "traveller" | "day" | "plan";
  reason: string | null;
  /** Door to door; null when nobody knows. */
  time: Range | null;
  km: number | null;
  /** The public transport route, when its timetable is known. */
  route: TransitRoute | null;
  /** That is the timetable of the day itself, so its clock times count. */
  exact: boolean;
  /** Lines from the saved choice, for when the route itself isn't at hand: "Metro 2, bus 4". */
  lines: string | null;
  /** The minutes were typed by a traveller. */
  typed: boolean;
  /**
   * It was settled on public transport, but nothing runs then ("late"), it's no quicker than
   * walking ("slow"), or the chosen route isn't among those found ("missing"). Then old minutes say
   * nothing about when to leave.
   */
  lost: "late" | "slow" | "missing" | null;
  /** Still waiting for an answer that matters. */
  loading: boolean;
}

/**
 * How many minutes slower than a car public transport may be and still be suggested (ours). Most
 * people take a train that's twenty minutes slower over a taxi across Tokyo or Paris. Where rides
 * are cheap and ordered by phone, they don't.
 */
const patience = (countryCode: string | undefined) =>
  countryCode && GRAB_COUNTRIES.has(countryCode) ? 10 : 25;
/** Finding the platform and the way out, which timetables leave out. Only for comparing (ours). */
const STATIONS = 5;

/** The longest public transport may take and still be suggested over the car. */
export const transitLimit = (car: Range, countryCode: string | undefined) =>
  Math.max(middle(car) + patience(countryCode), middle(car) * 1.3) - STATIONS;

const exactly = (minutes: number): Range => ({ low: minutes, high: minutes });

/** How long somebody's walking limit takes them. */
const limitMinutes = (limitKm: number) => (limitKm / 4.5) * 60;

const least = (routes: TransitRoute[], cost: (route: TransitRoute) => number) =>
  routes.reduce<TransitRoute | null>((best, r) => (!best || cost(r) < cost(best) ? r : best), null);

/** The way with walks this person would do first, then the least bother. */
export function easiest(routes: TransitRoute[], limitKm: number) {
  const limit = limitMinutes(limitKm);
  return least(routes, (r) => effort(r) + Math.max(0, r.longestWalk - limit));
}

/** Minutes from asking until they're there, the wait for the ride included. */
const until = (route: TransitRoute) => route.minutes + route.slack;

/** The minutes the plan leaves for a hop, while it's the plan's own times that are asked about. */
function room({ time, timeBefore, when, clocksDiffer }: Hop): number | null {
  if (!time || !timeBefore || clocksDiffer || !when.arrive || when.time !== time) return null;
  return minutesBetween(timeBefore, time);
}

/** The route to suggest: the easiest, or the easiest that fits between the two planned times. */
export function bestRoute(hop: Hop, timetable: Timetable | null | undefined, limitKm: number) {
  const routes = timetable?.routes ?? [];
  const minutes = timetable?.exact ? room(hop) : null;
  const fitting = minutes === null ? [] : routes.filter((r) => until(r) <= minutes);
  return easiest(fitting.length ? fitting : routes, limitKm);
}

/** The latest anybody can leave and still be there in time, of these routes. */
export const latest = (routes: TransitRoute[]) => least(routes, until);

/** How one mode would do on this hop, with what's known so far. */
export function wayBy(
  mode: TravelMode,
  hop: Hop,
  times: HopTimes,
  limitKm: number,
): Pick<Way, "time" | "km" | "route" | "exact" | "loading"> {
  const none = { time: null, km: null, route: null, exact: false };
  if (mode === "transit") {
    const route = bestRoute(hop, times.timetable, limitKm);
    return {
      ...none,
      route,
      exact: times.timetable?.exact ?? false,
      time: route && exactly(route.minutes),
      loading: hop.timetabled && times.timetable === undefined,
    };
  }
  const found = mode === "walk" ? times.walk : times.drive;
  if (!found) return { ...none, loading: found === undefined };
  return {
    ...none,
    km: found.km,
    time: mode === "walk" ? exactly(found.minutes) : driveRange(found, hop.when.time),
    loading: false,
  };
}

/** What the plan takes for a hop, and why. */
export function wayFor(
  hop: Hop,
  times: HopTimes,
  { limitKm, ride }: { limitKm: number; ride: Ride | null },
): Way {
  const way = (
    mode: TravelMode | null,
    by: Way["by"],
    reason: string | null = null,
    extra: Partial<Way> = {},
  ): Way => {
    const found = mode
      ? wayBy(mode, hop, times, limitKm)
      : { time: null, km: null, route: null, exact: false, loading: false };
    const why = mode === "transit" && !hop.past && !found.route ? times.timetable?.why : undefined;
    const lost = why ? (why === "late" ? "late" : "slow") : null;
    return { mode, by, reason, lines: null, typed: false, lost, ...found, ...extra };
  };

  const { choice } = hop;
  if (choice) {
    const route =
      choice.mode === "transit" && choice.route
        ? findRoute(times.timetable?.routes ?? [], { route: choice.route, lines: choice.lines })
        : null;
    const { minutes } = choice;
    const extra: Partial<Way> = {};
    if (choice.route || minutes !== undefined) {
      const why = hop.past ? undefined : times.timetable?.why;
      // The timetable moves on: a route's time now counts, not the one from when it was chosen.
      // Typed minutes stand alone: they aren't any line's own time.
      const known = choice.route && why ? undefined : (route?.minutes ?? minutes);
      Object.assign(extra, { route, time: known === undefined ? null : exactly(known) });
      if (known !== undefined) extra.loading = false;
      if (choice.route) {
        extra.lines = choice.lines ?? linesText(choice.route);
        if (times.timetable && !why && !route && !hop.past) extra.lost = "missing";
      } else Object.assign(extra, { typed: true, lost: null });
    }
    return way(choice.mode, "traveller", null, extra);
  }

  const straight = distanceKm(hop.from.coords, hop.to.coords);
  if (straight <= limitKm) {
    // The street route decides; until it's known the straight line says it's probably walkable.
    if (!times.walk || times.walk.km <= limitKm) return way("walk", "plan");
  }
  const open = way(null, "plan");
  if (straight > FLIGHT_KM) return open;
  if (ride) return way(ride, "day");

  if (needsFor(hop, times, { limitKm, ride }).some((need) => times[need] === undefined))
    return { ...open, loading: true };

  const car = times.drive ? driveRange(times.drive, hop.when.time) : null;
  const journey = straight > JOURNEY_KM;
  const route = bestRoute(hop, times.timetable, limitKm);
  const missing = missingFrom(hop.gap, times.timetable?.routes ?? []);
  if (route) {
    // Waiting half an hour for the bus is part of it, once it's known when they want to go.
    const timed = times.timetable?.exact && !hop.when.guess;
    const needs = route.minutes + (timed ? Math.max(0, route.slack - 10) : 0);
    // An hourly bus is no quicker than a car for somebody who has just missed it.
    const compare = car && (timed || route.slack < RARE);
    const byCar = car && !missing && !journey;
    // Somebody who set a short limit meant it, also on the way to the station.
    if (byCar && route.longestWalk > limitMinutes(limitKm) * 1.25 && middle(car) <= needs)
      return way("drive", "plan", `Public transport has a ${route.longestWalk} min walk in it`);
    if (!car || needs <= transitLimit(car, hop.countryCode))
      return way("transit", "plan", compare ? compared(middle(car) - needs) : null);
    // Known to be slow, unless its timetable leaves out the metro. Then nobody knows.
    if (byCar) return way("drive", "plan", faster(needs - middle(car), "public transport"));
  }
  if (car && !journey && !missing && times.timetable?.why)
    return way(
      "drive",
      "plan",
      times.timetable.why === "late"
        ? "No trains or buses around then"
        : "Quicker than public transport here",
    );
  return open;
}

const roughly = (minutes: number) => `About ${minutesText(exactly(nearest5(minutes)))}`;

function faster(by: number, than: string): string {
  return by >= 8 ? `${roughly(by)} faster than ${than}` : `Quicker than ${than}`;
}

function compared(saved: number): string {
  if (saved >= 8) return faster(saved, "a car");
  return saved > -8
    ? "About as quick as a car"
    : `${roughly(-saved)} longer than a car, without the taxi fare`;
}

// ---------- which answers a hop needs ----------

/** What to ask for before anybody opens the hop. Every service is free and shared: ask little. */
export function needsFor(
  hop: Hop,
  times: HopTimes,
  { limitKm, ride }: { limitKm: number; ride: Ride | null },
): (keyof HopTimes)[] {
  const straight = distanceKm(hop.from.coords, hop.to.coords);
  if (straight > FLIGHT_KM) return [];
  // The car first: how long it takes tells whether a slow timetable is worth a second look.
  const transit: (keyof HopTimes)[] = !hop.timetabled
    ? ["timetable"]
    : times.drive === undefined
      ? ["drive"]
      : ["drive", "timetable"];
  const { choice } = hop;
  if (choice) {
    // Typed minutes need nobody. A chosen route does: its times change with the day.
    if (choice.minutes !== undefined && !choice.route) return [];
    return choice.mode === "transit" ? transit : [choice.mode];
  }
  if (straight <= limitKm) {
    if (times.walk === undefined) return ["walk"];
    if (!times.walk || times.walk.km <= limitKm) return ["walk"];
  }
  if (ride) return ride === "transit" ? transit : ["drive"];
  const { timetable } = times;
  const nothing = !hop.timetabled || (timetable !== undefined && !timetable?.routes.length);
  const needs: (keyof HopTimes)[] = hop.timetabled ? transit : ["drive"];
  // Nothing can be suggested here, so say at least how long the walk would be.
  return nothing && !timetable?.why && straight <= MAYBE_WALK_KM ? [...needs, "walk"] : needs;
}

// ---------- when to leave ----------

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export function addMinutes(time: string, minutes: number): string {
  const total = (((toMinutes(time) + Math.round(minutes)) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Time in hand on top of the trip itself (ours). */
const SPARE: Record<TravelMode, number> = { walk: 5, transit: 10, drive: 5 };
/** Nothing else within this many minutes: a service to plan around (ours). */
export const RARE = 20;

/**
 * Minutes between the time that was asked for and the ride that suits it, on the day itself: an
 * hourly bus may get in forty minutes early. On a day that only stands in for it, they'd say
 * nothing about the real hour.
 */
export const slackOf = ({ route, exact }: Pick<Way, "route" | "exact">) =>
  exact && route ? route.slack : 0;

/** It runs so rarely that a leaving time worked out from a typical day could miss it. */
export const isRare = ({ route, exact }: Pick<Way, "route" | "exact">) =>
  !exact && !!route && route.slack >= RARE;

/** When to set off to be there by `time`, with a little in hand: on the last five minutes before. */
export function leaveBy(time: string, mode: TravelMode, needs: Range, slack = 0): string {
  const exact = toMinutes(addMinutes(time, -(needs.high + Math.max(SPARE[mode], slack))));
  return addMinutes("00:00", Math.floor(exact / 5) * 5);
}

/** About when they'd be there, leaving at `time`: the next five minutes after. */
export function arriveAt(time: string, needs: Range, slack = 0): string {
  return addMinutes("00:00", Math.ceil((toMinutes(time) + needs.high + slack) / 5) * 5);
}

/** A time to put in the plan for somebody leaving at `time`: one the plan won't call too close. */
export const planFor = (time: string, mode: TravelMode, needs: Range, slack = 0) =>
  arriveAt(time, needs, slack + SPARE[mode]);

const farBack = (before: string, time: string) => toMinutes(time) - toMinutes(before) < -720;
/** 23:30, then 00:15: the second is on the next day. So is a flight at 00:45 after a day out. */
export const pastMidnight = (before: string, time: string) =>
  farBack(before, time) || (time < "05:00" && time < before);

/** The date it is at `time` on this hop, for the plan's own time or one somebody tries out. */
export function dateAt(
  { dayDate, since, time: planned }: Pick<Hop, "dayDate" | "since" | "time">,
  time: string,
): string | null {
  if (!dayDate) return null;
  const nextDay = since
    ? since.nextDay || pastMidnight(since.time, time)
    : planned !== null && farBack(planned, time);
  return nextDay ? addDays(dayDate, 1) : dayDate;
}

/** Minutes from one planned time to the next, or null when they're not in that order. */
export function minutesBetween(before: string, time: string): number | null {
  const gap = toMinutes(time) - toMinutes(before);
  if (pastMidnight(before, time)) return gap + 1440;
  return gap >= 0 ? gap : null;
}

/**
 * Whether a way fits between two planned times. "tight" only when even its quickest doesn't, so
 * the plan never cries wolf over a rough estimate; "close" leaves nothing for the stop before.
 * "missed": there's time enough, but what gets there in time leaves too early.
 */
export function fits(
  gap: number,
  mode: TravelMode,
  needs: Range,
  slack = 0,
): "fits" | "close" | "tight" | "missed" {
  if (needs.low > gap) return "tight";
  if (needs.high + slack > gap) return slack ? "missed" : "close";
  return needs.high + SPARE[mode] > gap ? "close" : "fits";
}

// ---------- words ----------

/** "35 min", "2 h 5 min", "20–40 min", "1 h 10 min to 2 h" */
export function minutesText(time: Range): string {
  const one = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(" ");
  };
  if (time.low === time.high) return one(time.low);
  return time.high < 60 ? `${time.low}–${time.high} min` : `${one(time.low)} to ${one(time.high)}`;
}

/** Minutes on foot in a route worth a word, for somebody with this limit (ours); else null. */
export function muchWalking({ walkMinutes, longestWalk }: TransitRoute, limitKm: number) {
  const limit = limitMinutes(limitKm);
  return longestWalk > limit || walkMinutes > limit * 1.25 ? walkMinutes : null;
}

/** "Z>G" → "Z, G" */
const linesText = (key: string) => key.split(">").join(", ");

/** "Ginza Line", "Putrajaya Line, bus 173" */
export function routeLines(route: TransitRoute): string {
  return route.steps
    .filter(isRide)
    .map((ride, i) => {
      const name = rideName(ride);
      return i > 0 && /^(Bus|Train|Metro|Tram|Ferry) /.test(name)
        ? name[0]!.toLowerCase() + name.slice(1)
        : name;
    })
    .join(", ");
}

export const changesText = (changes: number) =>
  changes === 0 ? "no changes" : changes === 1 ? "1 change" : `${changes} changes`;

/** "Train", "Bus", "Ferry", or both kinds: what a route is, in a word. */
export function vehicleText(route: TransitRoute): string {
  const [first, second, third] = new Set(
    route.steps.filter(isRide).map(({ vehicle }) => (vehicle === "metro" ? "train" : vehicle)),
  );
  if (!first || third) return "Public transport";
  const word = first[0]!.toUpperCase() + first.slice(1);
  return second ? `${word} and ${second}` : word;
}
