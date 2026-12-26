import type { Coordinates, Place, Stop } from "@/lib/model";
import { nearestLocation } from "@/lib/places";

/**
 * Turns a plan day into route legs. Notes stay in the list but the route skips them;
 * a stop without a pin breaks the route on both sides.
 */

export interface RoutePoint {
  coords: Coordinates;
  label: string;
}

export interface StopLocation {
  /** Branch id, or the place id when the place has no branches. */
  id: string;
  name: string;
  coords: Coordinates | null;
  isBranch: boolean;
}

export type ChainEntry =
  | { kind: "stop"; stopId: string; location: StopLocation | null }
  | { kind: "note"; stopId: string };

export type ChainLeg =
  /** `fromStopId` is null when it leads from the day's starting point. */
  | { toStopId: string; fromStopId: string | null; from: RoutePoint; to: RoutePoint }
  | { toStopId: string; broken: "unlocated-from" | "unlocated-to" | "no-start" };

export function locateStop(
  stop: Stop,
  place: Place | undefined,
  near: Coordinates | null,
): StopLocation | null {
  if (!place) return null;
  const location = nearestLocation(place, near, stop.branchId);
  return {
    id: location.id,
    name: location.name,
    coords: location.coords,
    isBranch: !!location.branch,
  };
}

/**
 * Legs for one day's stops (already in order). `start` is the day's starting point, or null when
 * there is none. With `skipDoneFromStart` (starting from the traveller's position), stops already
 * ticked off at the top of the day get no leg.
 */
export function buildDayChain(
  stops: Stop[],
  places: Map<string, Place>,
  start: RoutePoint | null,
  options: { skipDoneFromStart?: boolean } = {},
): { entries: ChainEntry[]; legs: ChainLeg[] } {
  const entries: ChainEntry[] = [];
  const legs: ChainLeg[] = [];
  let cursor: RoutePoint | null = start;
  let cursorStopId: string | null = null;
  let first = true;
  let skipping = options.skipDoneFromStart === true;

  for (const stop of stops) {
    if (stop.kind === "note" || !stop.placeId) {
      entries.push({ kind: "note", stopId: stop.id });
      continue;
    }
    const location = locateStop(
      stop,
      places.get(stop.placeId),
      cursor?.coords ?? start?.coords ?? null,
    );
    entries.push({ kind: "stop", stopId: stop.id, location });

    if (skipping && stop.done) {
      first = false;
      continue;
    }
    skipping = false;

    const here = location?.coords ? { coords: location.coords, label: location.name } : null;
    if (!here) {
      legs.push({ toStopId: stop.id, broken: "unlocated-to" });
      cursor = null;
    } else if (!cursor) {
      // Nothing to come from: the first stop of a day without a start needs no leg.
      if (!(first && !start)) legs.push({ toStopId: stop.id, broken: "unlocated-from" });
      cursor = here;
    } else {
      legs.push({ toStopId: stop.id, fromStopId: cursorStopId, from: cursor, to: here });
      cursor = here;
    }
    cursorStopId = stop.id;
    first = false;
  }
  return { entries, legs };
}
