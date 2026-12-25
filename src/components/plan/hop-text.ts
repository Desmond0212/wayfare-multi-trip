/** The words for a hop in the plan, kept apart from the component so they can be tested. */
import { distanceKm, formatKm } from "@/lib/places";
import type { TravelMode } from "@/lib/model";
import {
  arriveAt,
  changesText,
  FLIGHT_KM,
  JOURNEY_KM,
  fits,
  leaveBy,
  linesText,
  minutesBetween,
  minutesText,
  routeLines,
  vehicleText,
  wayBy,
  type Hop,
  type HopTimes,
  type Way,
} from "@/lib/travel";

export type CarWord = "taxi" | "Grab";

export interface HopText {
  main: string;
  sub: string | null;
  /** The planned times don't leave enough for it. */
  warning: string | null;
}

export const modeLabel = (mode: TravelMode, car: CarWord): string =>
  mode === "walk" ? "Walk" : mode === "transit" ? "Public transport" : `Car or ${car}`;

const NOT_NOW = "Times aren't available right now";

export function hopText(
  hop: Hop,
  way: Way,
  times: HopTimes,
  { car, done = false, limitKm }: { car: CarWord; done?: boolean; limitKm: number },
): HopText {
  const straight = distanceKm(hop.from.coords, hop.to.coords);
  const far = `about ${formatKm(straight)}`;
  const label = way.mode && modeLabel(way.mode, car);
  if (way.loading)
    return {
      main: label ? `${label} · ${far}` : `Too far to walk · ${far}`,
      sub: label ? "Working out the time…" : "Comparing the ways to get there…",
      warning: null,
    };

  let main: string;
  let sub: string | null;
  if (way.mode === "walk") {
    main = way.time ? `Walk · ${minutesText(way.time)}` : `Walk · ${far}`;
    sub = way.km !== null ? formatKm(way.km) : way.typed ? "Time typed by a traveller" : NOT_NOW;
  } else if (way.mode === "transit") {
    const name = way.route ? vehicleText(way.route) : label;
    main = way.time ? `${name} · about ${minutesText(way.time)}` : `${name} · ${far}`;
    sub = way.route
      ? [routeLines(way.route), way.reason ?? changesText(way.route.changes)].join(" · ")
      : way.lines
        ? linesText(way.lines)
        : way.typed
          ? "Time typed by a traveller"
          : hop.past
            ? null
            : "Time not known. Tap to check it and add it";
  } else if (way.mode === "drive") {
    main = `${label} · ${way.time ? minutesText(way.time) : far}`;
    sub =
      way.reason ??
      (way.km !== null
        ? `${formatKm(way.km)}, usual traffic`
        : way.typed
          ? "Time typed by a traveller"
          : NOT_NOW);
  } else if (straight > FLIGHT_KM) {
    return { main: `${formatKm(straight)} away`, sub: "Add your flight as a note", warning: null };
  } else if (straight > JOURNEY_KM) {
    main = `A long way · ${far}`;
    sub = "Tap to choose, or add your train or flight as a note";
  } else {
    const drive = wayBy("drive", hop, times, limitKm);
    main = `Too far to walk · ${drive.km !== null ? formatKm(drive.km) : far}`;
    sub = drive.time ? `Car or ${car} ${minutesText(drive.time)}, train time not known` : NOT_NOW;
  }
  if (hop.past || done || hop.clocksDiffer || !hop.time || !way.mode || !way.time)
    return { main, sub, warning: null };

  const gap = hop.timeBefore ? minutesBetween(hop.timeBefore, hop.time) : null;
  if (gap !== null) {
    const fit = fits(gap, way.mode, way.time);
    if (fit !== "fits")
      return {
        main,
        sub,
        warning: `${fit === "tight" ? "Too tight" : "Little time to spare"}: only ${minutesText({ low: gap, high: gap })} between the two times`,
      };
  }
  return {
    main,
    sub: [`Leave by ${leaveBy(hop.time, way.mode, way.time)}`, sub].filter(Boolean).join(" · "),
    warning: null,
  };
}

/** "Leave by 13:20" or "There about 10:35", for the time somebody is trying out. */
export function whenText(when: Hop["when"], mode: TravelMode, time: Way["time"]): string | null {
  if (!time) return null;
  return when.arrive
    ? `Leave by ${leaveBy(when.time, mode, time)}`
    : `There about ${arriveAt(when.time, time)}`;
}
