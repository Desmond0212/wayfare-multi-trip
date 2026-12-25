import { useCallback, useEffect, useRef, useState } from "react";
import type { Ride } from "@/lib/model";
import { distanceKm } from "@/lib/places";
import { getDrive, getWalk } from "@/lib/routing";
import { getTimetable, savedTimetable, type TransitAsk } from "@/lib/transit";
import {
  driveRange,
  FLIGHT_KM,
  needsFor,
  transitLimit,
  type Hop,
  type HopTimes,
} from "@/lib/travel";
import { getForecast } from "@/lib/weather";

interface Prefs {
  limitKm: number;
  ride: Ride | null;
}

export interface LoadOptions {
  /** Every way, not only the ones the plan needs to suggest one. */
  all?: boolean;
  /** Asks again for what couldn't be reached. */
  again?: boolean;
}

/** What the answers depend on: the two points and when. */
export function hopKey({ from, to, date, when, zone, zoneGuessed }: Hop): string {
  const point = ({ coords }: Hop["from"]) => `${coords.lat},${coords.lng}`;
  const time = `${date}@${when.time}${when.arrive ? "a" : "d"}`;
  return `${point(from)}>${point(to)}@${time}@${zone}${zoneGuessed ? "?" : ""}`;
}

/** Undefined when it can't be asked yet. */
async function answer(
  need: keyof HopTimes,
  hop: Hop,
  times: HopTimes,
  force: boolean,
): Promise<Partial<HopTimes> | undefined> {
  const [from, to] = [hop.from.coords, hop.to.coords];
  const keep = !hop.fromHere;
  if (need === "walk") return { walk: await getWalk(from, to, { keep }) };
  if (need === "drive") return { drive: await getDrive(from, to, { keep }) };
  if (!hop.timetabled) return { timetable: null };
  // The forecast names the city's zone, and then this is another hop: see `zones` in DayView.
  if (hop.zoneGuessed && hop.city && !hop.past)
    if ((await getForecast(hop.city.lat, hop.city.lng))?.timeZone) return undefined;
  const { date, zone, zoneGuessed } = hop;
  const ask: TransitAsk = { from, to, date, zone, zoneGuessed, ...hop.when };
  if (times.drive)
    ask.poorAbove = transitLimit(driveRange(times.drive, hop.when.time), hop.countryCode);
  return { timetable: hop.past ? savedTimetable(ask) : await getTimetable(ask, { force, keep }) };
}

/** Fills in what a hop needs, one answer at a time, telling `onTimes` after each. */
export async function loadHop(
  hop: Hop,
  known: HopTimes,
  prefs: Prefs,
  onTimes: (found: Partial<HopTimes>) => void,
  { all = false, again = false }: LoadOptions = {},
): Promise<void> {
  let times: HopTimes = again
    ? Object.fromEntries(Object.entries(known).filter(([, value]) => value !== null))
    : known;
  const fill = async (need: keyof HopTimes): Promise<boolean> => {
    if (times[need] !== undefined) return true;
    const found = await answer(need, hop, times, again);
    onTimes(found ?? {});
    times = { ...times, ...found };
    return !!found;
  };
  if (all) {
    if (distanceKm(hop.from.coords, hop.to.coords) > FLIGHT_KM) return;
    await Promise.all([fill("drive").then(() => fill("timetable")), fill("walk")]);
    return;
  }
  for (;;) {
    const next = needsFor(hop, times, prefs).find((need) => times[need] === undefined);
    if (!next || !(await fill(next))) return;
  }
}

/** A service that's having trouble is left alone for two minutes: see `PAUSE` in transit.ts. */
const TRY_AGAIN = 130_000;

/**
 * Times for the day's hops, filled in as they come. The plan and the open sheet share them: `load`
 * asks for one hop more, or for all its ways, and `attempt` goes up when it's time to ask again.
 */
export function useHopTimes(hops: Hop[], prefs: Prefs) {
  const [known, setKnown] = useState<Record<string, HopTimes>>({});
  const [attempt, setAttempt] = useState(0);
  const latest = useRef({ known, prefs });
  latest.current = { known, prefs };

  const load = useCallback((hop: Hop, options?: LoadOptions) => {
    const key = hopKey(hop);
    void loadHop(
      hop,
      latest.current.known[key] ?? {},
      latest.current.prefs,
      // Kept by hop, so a late answer never lands on another one.
      (found) => setKnown((all) => ({ ...all, [key]: { ...all[key], ...found } })),
      options,
    );
  }, []);

  // Back online: what couldn't be reached may answer now.
  useEffect(() => {
    const again = () => setAttempt((n) => n + 1);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, []);

  const signature = JSON.stringify([
    hops.map((hop) => [hopKey(hop), hop.choice, hop.timetabled]),
    prefs.limitKm,
    prefs.ride,
  ]);
  const doneAttempt = useRef(0);
  useEffect(() => {
    const again = doneAttempt.current !== attempt;
    doneAttempt.current = attempt;
    for (const hop of hops) load(hop, { again });
    // `signature` holds everything a request depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, attempt]);

  // Once more by itself after a short outage; after that it's up to "Try again".
  const triedAgain = useRef(false);
  const unreached = hops.some((hop) => {
    const times = known[hopKey(hop)] ?? {};
    const failed = (need: keyof HopTimes) =>
      times[need] === null && (need !== "timetable" || (hop.timetabled && !hop.past));
    return needsFor(hop, times, prefs).some(failed);
  });
  useEffect(() => {
    if (!unreached || triedAgain.current) return;
    const timer = setTimeout(() => {
      triedAgain.current = true;
      setAttempt((n) => n + 1);
    }, TRY_AGAIN);
    return () => clearTimeout(timer);
  }, [unreached]);

  return {
    timesOf: (hop: Hop): HopTimes => known[hopKey(hop)] ?? {},
    load,
    attempt,
  };
}
