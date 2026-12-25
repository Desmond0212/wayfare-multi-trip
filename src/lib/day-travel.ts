/** A plan day's legs as hops to travel, and what they add up to. */
import type { ChainLeg } from "@/lib/day-route";
import { hoursBetween } from "@/lib/countries";
import type { Coordinates, Day, Destination, Place, Slot, Stop } from "@/lib/model";
import { coordsOf, distanceKm, GRAB_COUNTRIES } from "@/lib/places";
import { gapAt, hasTimetable } from "@/lib/transit";
import {
  choiceFor,
  dateAt,
  FLIGHT_KM,
  pastMidnight,
  type Hop,
  type Range,
  type Way,
} from "@/lib/travel";
import { dateIn } from "@/lib/weather";
import { zoneAt } from "@/lib/zoned-time";

/** When people are usually out for these, to ask a timetable about a stop without a time. */
const USUAL: Record<Slot, string> = {
  breakfast: "09:00",
  lunch: "12:00",
  coffee: "15:00",
  dinner: "18:30",
  night: "21:30",
};
const MORNING = "10:00";
/** A day is over some hours after midnight: people are still on their way home (ours). */
const NIGHT_HOURS = 4 * 3_600_000;

export const carWord = (countryCode: string | undefined) =>
  countryCode && GRAB_COUNTRIES.has(countryCode) ? "Grab" : "taxi";

export function hopsOf(
  legs: ChainLeg[],
  {
    day,
    stops,
    places,
    destinations,
    fromDevice,
    now = new Date(),
  }: {
    day: Pick<Day, "date" | "destinationId">;
    stops: Stop[];
    places: Map<string, Place>;
    destinations: Destination[];
    fromDevice: boolean;
    now?: Date;
  },
): Hop[] {
  const stopById = new Map(stops.map((s) => [s.id, s]));
  const dayDestination = destinations.find((d) => d.id === day.destinationId) ?? destinations[0];
  const destinationOf = (stop: Stop | undefined) => {
    const place = stop?.placeId ? places.get(stop.placeId) : undefined;
    return destinations.find((d) => d.id === place?.destinationId) ?? dayDestination;
  };
  const zoneOf = (destination: Destination | undefined, at: Coordinates) =>
    zoneAt(destination?.countryCode, destination ? coordsOf(destination) : null, at);
  // The last time planned before each stop. A night out: past midnight, it's really the next day.
  const sinceBefore = new Map<string, Hop["since"]>();
  let since: Hop["since"] = null;
  for (const { id, time } of stops) {
    sinceBefore.set(id, since);
    if (time)
      since = { time, nextDay: !!since && (since.nextDay || pastMidnight(since.time, time)) };
  }
  // And the next one planned after it.
  const nextAfter = new Map<string, string | null>();
  let next: string | null = null;
  for (const { id, time } of [...stops].reverse()) {
    nextAfter.set(id, next);
    next = time ?? next;
  }
  const indexOf = new Map(stops.map((s, i) => [s.id, i]));
  return legs.flatMap((leg): Hop[] => {
    const stop = stopById.get(leg.toStopId);
    if (!("from" in leg) || !stop) return [];
    const destination = destinationOf(stop);
    const countryCode = destination?.countryCode;
    const { zone, guessed } = zoneOf(destination, leg.to.coords);
    const before = leg.fromStopId ? stopById.get(leg.fromStopId) : undefined;
    const cityBefore = destinationOf(before);
    const zoneBefore = before ? zoneOf(cityBefore, leg.from.coords).zone : zone;
    const fromHere = fromDevice && !leg.fromStopId;
    const since = sinceBefore.get(stop.id) ?? null;
    const plan = { dayDate: day.date, since, time: stop.time };
    const when = whenOf(stop, before?.time ?? null, since, nextAfter.get(stop.id) ?? null);
    const date = dateAt(plan, when.time);
    const early = new Date(now.getTime() - NIGHT_HOURS);
    return [
      {
        toStopId: leg.toStopId,
        fromStopId: leg.fromStopId,
        from: leg.from,
        to: leg.to,
        fromHere,
        choice: fromHere ? null : choiceFor(stop.travel, leg.from.coords, leg.to.coords),
        ...plan,
        timeBefore: before?.time ?? null,
        date,
        when,
        noted: indexOf.get(stop.id)! - (before ? indexOf.get(before.id)! : -1) > 1,
        zone,
        zoneBefore,
        zoneGuessed: guessed,
        city: destination ? coordsOf(destination) : null,
        clocksDiffer: !!hoursBetween(zoneBefore, zone, date ? new Date(`${date}T12:00Z`) : now),
        past: date !== null && date < dateIn(zone, early),
        countryCode,
        timetabled: hasTimetable(countryCode),
        gap: gapAt(leg.to.coords),
      },
    ];
  });
}

/** Earlier than this isn't the start of a day out but the end of one, such as a flight at 00:45. */
const FIRST_START = "03:00";

/**
 * When to look a hop up. Without a time on either stop, about when they're out: not before what's
 * planned earlier in the day (a note with a time counts too), nor after what's planned next.
 */
function whenOf(
  stop: Stop,
  before: string | null,
  since: Hop["since"],
  next: string | null,
): Hop["when"] {
  if (stop.time) return { time: stop.time, arrive: true };
  if (before && since?.time === before) return { time: before, arrive: false };
  const sameDay =
    next !== null && next >= FIRST_START && !(since && pastMidnight(since.time, next));
  const fits = (time: string) =>
    !(since && (since.nextDay || since.time > time)) && !(sameDay && time > next);
  const usual = stop.slot ? USUAL[stop.slot] : null;
  if (usual && fits(usual)) return { time: usual, arrive: false, guess: true };
  if (since) return { time: since.time, arrive: false, guess: true };
  // Before an early flight, ten in the morning is hours too late.
  if (next && !fits(MORNING)) return { time: next, arrive: true, guess: true };
  return { time: MORNING, arrive: false, guess: true };
}

/**
 * The quickest travel, in minutes, between the last planned time and each stop before a hop: what
 * is gone by then even without looking at anything.
 */
export function spentBefore(
  hops: Hop[],
  stops: Stop[],
  wayOf: (hop: Hop) => Way,
): Map<string, number> {
  const hopTo = new Map(hops.map((hop) => [hop.toStopId, hop]));
  const spent = new Map<string, number>();
  let sum = 0;
  for (const { id, time } of stops) {
    const hop = hopTo.get(id);
    if (hop) {
      spent.set(id, sum);
      // Over a border the two clock times can't be compared, so nothing counts until the next one.
      sum += hop.clocksDiffer ? -Infinity : (wayOf(hop).time?.low ?? 0);
    }
    if (time) sum = 0;
  }
  return spent;
}

export interface DayTotals {
  walkKm: number;
  /** The walks to and from some hop's stations aren't known, so `walkKm` is a part of it. */
  moreWalking: boolean;
  transit: number;
  drives: number;
  /** Too far to walk, and nobody has picked a way yet. */
  open: number;
  /** Time on the way, of the hops whose time is known. */
  time: Range;
  /** Some hop's time isn't known, so `time` is a part of it. */
  partial: boolean;
  ready: boolean;
}

export function dayTotals(hops: Hop[], wayOf: (hop: Hop) => Way): DayTotals {
  const totals: DayTotals = {
    walkKm: 0,
    moreWalking: false,
    transit: 0,
    drives: 0,
    open: 0,
    time: { low: 0, high: 0 },
    partial: false,
    ready: true,
  };
  for (const hop of hops) {
    const way = wayOf(hop);
    if (way.loading) totals.ready = false;
    if (way.mode === "walk")
      totals.walkKm += way.km ?? distanceKm(hop.from.coords, hop.to.coords) * 1.25;
    else if (way.mode === "transit") {
      totals.transit += 1;
      // Walking to and from stations counts too: it's what tires people out.
      totals.walkKm += ((way.route?.walkMinutes ?? 0) / 60) * 4.5;
      if (!way.route) totals.moreWalking = true;
    } else if (way.mode === "drive") totals.drives += 1;
    // Nobody has to choose any more on a day that's over, nor between ways to fly.
    else if (!hop.past && distanceKm(hop.from.coords, hop.to.coords) <= FLIGHT_KM) totals.open += 1;
    if (way.time) {
      totals.time.low += way.time.low;
      totals.time.high += way.time.high;
    } else totals.partial = true;
  }
  // A sum of rough ranges to the minute would only look precise.
  if (totals.time.low !== totals.time.high) {
    totals.time.low = Math.round(totals.time.low / 5) * 5;
    totals.time.high = Math.round(totals.time.high / 5) * 5;
  }
  return totals;
}
