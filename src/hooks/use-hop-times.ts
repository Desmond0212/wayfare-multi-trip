import { useEffect, useRef, useState } from "react";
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

interface Prefs {
  limitKm: number;
  ride: Ride | null;
}

/** What the answers depend on: the two points and when. */
export function hopKey({ from, to, date, when }: Hop): string {
  const point = ({ coords }: Hop["from"]) => `${coords.lat},${coords.lng}`;
  return `${point(from)}>${point(to)}@${date}@${when.time}${when.arrive ? "a" : "d"}`;
}

async function answer(
  need: keyof HopTimes,
  hop: Hop,
  times: HopTimes,
  force: boolean,
): Promise<Partial<HopTimes>> {
  const [from, to] = [hop.from.coords, hop.to.coords];
  if (need === "walk") return { walk: await getWalk(from, to) };
  if (need === "drive") return { drive: await getDrive(from, to) };
  if (!hop.timetabled) return { timetable: null };
  const ask: TransitAsk = { from, to, date: hop.date, zone: hop.zone, ...hop.when };
  if (times.drive)
    ask.poorAbove = transitLimit(driveRange(times.drive, hop.when.time), hop.countryCode);
  return { timetable: hop.past ? savedTimetable(ask) : await getTimetable(ask, { force }) };
}

/** Fills in what a hop needs, one answer at a time, telling `onTimes` after each. */
export async function loadHop(
  hop: Hop,
  known: HopTimes,
  prefs: Prefs,
  onTimes: (times: HopTimes) => void,
  { all = false, force = false }: { all?: boolean; force?: boolean } = {},
): Promise<void> {
  let times = known;
  const fill = async (need: keyof HopTimes) => {
    if (times[need] !== undefined && !(force && times[need] === null)) return;
    const found = await answer(need, hop, times, force);
    times = { ...times, ...found };
    onTimes(times);
  };
  if (all) {
    if (distanceKm(hop.from.coords, hop.to.coords) > FLIGHT_KM) return;
    await Promise.all([fill("drive").then(() => fill("timetable")), fill("walk")]);
    return;
  }
  for (;;) {
    const next = needsFor(hop, times, prefs).find((need) => times[need] === undefined);
    if (!next) return;
    await fill(next);
  }
}

/**
 * Times for a list of hops, filled in as they come. With `all`, every way is asked for, not only
 * the ones the plan needs to suggest one. `retry` asks again for what couldn't be reached.
 */
export function useHopTimes(hops: Hop[], prefs: Prefs, all = false) {
  const [known, setKnown] = useState<Record<string, HopTimes>>({});
  const [attempt, setAttempt] = useState(0);
  const knownRef = useRef(known);
  knownRef.current = known;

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
    all,
  ]);
  const doneAttempt = useRef(0);
  useEffect(() => {
    let active = true;
    const force = doneAttempt.current !== attempt;
    doneAttempt.current = attempt;
    for (const hop of hops) {
      const key = hopKey(hop);
      let times = knownRef.current[key] ?? {};
      if (force)
        times = Object.fromEntries(Object.entries(times).filter(([, value]) => value !== null));
      void loadHop(
        hop,
        times,
        prefs,
        (next) => {
          if (active) setKnown((all) => ({ ...all, [key]: { ...all[key], ...next } }));
        },
        { all, force },
      );
    }
    return () => {
      active = false;
    };
    // `signature` holds everything a request depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, attempt]);

  return {
    timesOf: (hop: Hop): HopTimes => known[hopKey(hop)] ?? {},
    retry: () => setAttempt((n) => n + 1),
  };
}
