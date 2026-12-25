/** A plan day's legs as hops to travel, and what they add up to. */
import type { ChainLeg } from "@/lib/day-route";
import { addDays } from "@/lib/calendar";
import { hoursBetween } from "@/lib/countries";
import type { Coordinates, Day, Destination, Place, Slot, Stop } from "@/lib/model";
import { coordsOf, distanceKm, GRAB_COUNTRIES } from "@/lib/places";
import { gapAt, hasTimetable } from "@/lib/transit";
import { choiceFor, pastMidnight, type Hop, type Range, type Way } from "@/lib/travel";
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
  // A night out: from the first stop after midnight on, it's really the next day.
  const nextDay = new Set<string>();
  let last: string | null = null;
  for (const { id, time } of stops) {
    if (nextDay.size || (time && last && pastMidnight(last, time))) nextDay.add(id);
    last = time ?? last;
  }
  return legs.flatMap((leg): Hop[] => {
    const stop = stopById.get(leg.toStopId);
    if (!("from" in leg) || !stop) return [];
    const destination = destinationOf(stop);
    const countryCode = destination?.countryCode;
    const { zone, guessed } = zoneOf(destination, leg.to.coords);
    const before = leg.fromStopId ? stopById.get(leg.fromStopId) : undefined;
    const cityBefore = destinationOf(before);
    const fromHere = fromDevice && !leg.fromStopId;
    return [
      {
        toStopId: leg.toStopId,
        fromStopId: leg.fromStopId,
        from: leg.from,
        to: leg.to,
        fromHere,
        choice: fromHere ? null : choiceFor(stop.travel, leg.from.coords, leg.to.coords),
        time: stop.time,
        timeBefore: before?.time ?? null,
        date:
          day.date && nextDay.has((stop.time ? stop : (before ?? stop)).id)
            ? addDays(day.date, 1)
            : day.date,
        when: stop.time
          ? { time: stop.time, arrive: true }
          : { time: before?.time ?? (stop.slot ? USUAL[stop.slot] : MORNING), arrive: false },
        zone,
        zoneGuessed: guessed,
        city: destination ? coordsOf(destination) : null,
        clocksDiffer:
          !!before && !!hoursBetween(zoneOf(cityBefore, leg.from.coords).zone, zone, now),
        past: day.date !== null && day.date < dateIn(zone, now),
        countryCode,
        timetabled: hasTimetable(countryCode),
        gap: gapAt(leg.to.coords),
      },
    ];
  });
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
    // Nobody has to choose any more on a day that's over.
    else if (!hop.past) totals.open += 1;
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
