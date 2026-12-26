/** The words for a hop in the plan, kept apart from the component so they can be tested. */
import { distanceKm, formatKm } from "@/lib/places";
import type { TravelMode } from "@/lib/model";
import {
  arriveAt,
  changesText,
  FLIGHT_KM,
  JOURNEY_KM,
  fits,
  isRare,
  latest,
  leaveBy,
  minutesBetween,
  minutesText,
  muchWalking,
  RARE,
  routeLines,
  slackOf,
  vehicleText,
  wayBy,
  type Hop,
  type HopTimes,
  type Way,
} from "@/lib/travel";
import { isRide } from "@/lib/transit";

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
const TYPED = "Time typed by a traveller";
/** Longer than this on foot is too far, whatever somebody's limit is (ours). */
const TOO_FAR = 45;

export function hopText(
  hop: Hop,
  way: Way,
  times: HopTimes,
  {
    car,
    done = false,
    limitKm,
    canSave,
    spent = 0,
  }: {
    car: CarWord;
    done?: boolean;
    limitKm: number;
    /** Minutes gone on the way since the last planned time: `spentBefore`. */
    spent?: number;
    /** They may save a way for this hop. */
    canSave: boolean;
  },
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
    sub = way.typed ? TYPED : way.km !== null ? formatKm(way.km) : NOT_NOW;
  } else if (way.mode === "transit") {
    const name = way.route ? vehicleText(way.route) : label;
    main = way.time ? `${name} · about ${minutesText(way.time)}` : `${name} · ${far}`;
    const onFoot = way.route && muchWalking(way.route, limitKm);
    sub = way.route
      ? [
          routeLines(way.route),
          onFoot ? `${onFoot} min of it on foot` : (way.reason ?? changesText(way.route.changes)),
        ].join(" · ")
      : way.lines
        ? way.lines
        : way.typed
          ? TYPED
          : hop.past
            ? null
            : canSave
              ? "Time not known. Tap to check it and add it"
              : "Time not known";
  } else if (way.mode === "drive") {
    main = `${label} · ${way.time ? minutesText(way.time) : far}`;
    sub = way.typed
      ? TYPED
      : (way.reason ?? (way.km !== null ? `${formatKm(way.km)}, usual traffic` : NOT_NOW));
  } else if (straight > FLIGHT_KM) {
    const sub = hop.noted || hop.past ? null : "Add your flight as a note";
    return { main: `${formatKm(straight)} away`, sub, warning: null };
  } else if (straight > JOURNEY_KM) {
    main = `A long way · ${far}`;
    sub = "Tap to choose, or add your train or flight as a note";
  } else {
    const drive = wayBy("drive", hop, times, limitKm).time;
    const byCar = drive && `Car or ${car} ${minutesText(drive)}`;
    if (hop.past) return { main: `${formatKm(straight)} apart`, sub: byCar, warning: null };
    const { walk } = times;
    const walkable = !!walk && walk.minutes <= TOO_FAR;
    main = walkable
      ? `${walk.minutes} min on foot · ${formatKm(walk.km)}`
      : `Too far to walk · ${far}`;
    sub = byCar ? `${byCar}, public transport not known` : NOT_NOW;
    if (walkable) sub = `Past the ${formatKm(limitKm)} you'd walk. ${sub}`;
  }
  if (hop.past || done) return { main, sub, warning: null };
  const say = (first: string | null) => ({
    main,
    sub: [first, sub].filter(Boolean).join(" · ") || null,
    warning: null,
  });
  // It can't be promised, and a chosen route's old minutes give no time to leave.
  if (way.lost === "late")
    return { main, sub, warning: `Nothing seems to run around ${hop.when.time}. Tap to check` };
  if (way.lost === "slow")
    return { main, sub: "No quicker than walking then, tap to compare", warning: null };
  if (way.lost)
    return {
      main,
      sub: `${way.lines} · not among the ways found for ${hop.when.time}, tap to compare`,
      warning: null,
    };
  if (hop.clocksDiffer || !way.mode || !way.time) return { main, sub, warning: null };
  if (way.route && times.timetable?.standIn) return say("Check that it runs that day");

  const slack = slackOf(way);
  const rare = isRare(way) || (hop.when.guess && slack >= RARE);
  if (!hop.time) {
    const ride = way.route?.steps.find(isRide);
    return say(
      rare
        ? "Runs rarely, check the times"
        : ride && !hop.when.arrive && slack >= RARE
          ? `Next one ${ride.leaves}`
          : null,
    );
  }

  const gap = hop.timeBefore ? minutesBetween(hop.timeBefore, hop.time) : null;
  if (gap !== null) {
    const fit = fits(gap, way.mode, way.time, slack);
    if (fit === "missed") {
      const last = way.by === "traveller" ? way.route : latest(times.timetable?.routes ?? []);
      const leaves = (last ?? way.route!).leaves;
      return { main, sub, warning: `Too tight: to be there in time you'd leave at ${leaves}` };
    }
    if (fit !== "fits")
      return {
        main,
        sub,
        warning: `${fit === "tight" ? "Too tight" : "Little time to spare"}: only ${minutesText({ low: gap, high: gap })} between the two times`,
      };
  }
  // Stops without a time in between hide a day that can't work, unless their travel is counted.
  if (!hop.timeBefore && hop.since) {
    const free = minutesBetween(hop.since.time, hop.time);
    if (free !== null && spent > 0 && way.time.low > free - spent)
      return {
        main,
        sub,
        warning: `Too tight: not enough time to get here from the stop at ${hop.since.time}`,
      };
  }
  return say(
    rare
      ? "Runs rarely, check the times"
      : `Leave by ${leaveBy(hop.time, way.mode, way.time, slack)}`,
  );
}

/** "Leave by 13:20" or "There about 10:35", for the time somebody is trying out. */
export function whenText(
  when: Hop["when"],
  mode: TravelMode,
  way: Pick<Way, "time" | "route" | "exact">,
): string | null {
  // How rarely it runs is said beside the route itself.
  if (!way.time || isRare(way)) return null;
  const slack = slackOf(way);
  return when.arrive
    ? `Leave by ${leaveBy(when.time, mode, way.time, slack)}`
    : `There about ${arriveAt(when.time, way.time, slack)}`;
}
