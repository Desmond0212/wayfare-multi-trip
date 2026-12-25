import { describe, expect, it } from "vitest";
import { hopText, whenText } from "@/components/plan/hop-text";
import { carWord, dayTotals, hopsOf, spentBefore } from "@/lib/day-travel";
import { buildDayChain } from "@/lib/day-route";
import { mapLinks, toChinaGrid } from "@/lib/map-links";
import type { Stop, TravelChoice } from "@/lib/model";
import type { Timetable, TransitRoute } from "@/lib/transit";
import {
  arriveAt,
  choiceFor,
  dateAt,
  driveRange,
  fits,
  leaveBy,
  minutesBetween,
  minutesText,
  needsFor,
  planFor,
  vehicleText,
  wayFor,
  type Hop,
  type HopTimes,
} from "@/lib/travel";
import { day, destination, place, stop } from "@/test/plan-fixtures";

const ueno = { lat: 35.7148, lng: 139.7745 };
const shinjuku = { lat: 35.6852, lng: 139.71 };
const nearby = { lat: 35.7118, lng: 139.7772 };

function hop(extra: Partial<Hop> = {}): Hop {
  return {
    toStopId: "s2",
    fromStopId: "s1",
    from: { coords: ueno, label: "Ueno Park" },
    to: { coords: shinjuku, label: "Shinjuku Gyoen" },
    fromHere: false,
    choice: null,
    time: null,
    timeBefore: null,
    since: null,
    dayDate: "2027-03-10",
    date: "2027-03-10",
    when: { time: "10:00", arrive: false },
    noted: false,
    zone: "Asia/Tokyo",
    zoneBefore: "Asia/Tokyo",
    zoneGuessed: false,
    city: { lat: 35.68, lng: 139.76 },
    clocksDiffer: false,
    past: false,
    countryCode: "JP",
    timetabled: true,
    gap: null,
    ...extra,
  };
}

function route(minutes: number, extra: Partial<TransitRoute> = {}): TransitRoute {
  return {
    key: "JY",
    minutes,
    changes: 0,
    walkMinutes: 11,
    longestWalk: 7,
    leaves: "10:02",
    arrives: "10:37",
    slack: 2,
    steps: [
      { walk: 4, to: "Ueno" },
      {
        vehicle: "train",
        code: "JY",
        name: "Yamanote Line",
        towards: null,
        colour: "#9acd32",
        from: "Ueno",
        to: "Shinjuku",
        minutes: minutes - 11,
        stops: 11,
        wait: 0,
        leaves: "10:06",
        arrives: "10:30",
        path: [],
      },
      { walk: 7, to: null },
    ],
    ...extra,
  };
}

const timetable = (routes: TransitRoute[], extra: Partial<Timetable> = {}): Timetable => ({
  routes,
  date: "2026-12-30",
  exact: false,
  askedAt: 0,
  ...extra,
});

const prefs = { limitKm: 1.2, ride: null };
const metro = { what: "the metro", vehicles: ["metro" as const] };
/** The empty-road drive the routing service gives for this hop. */
const drive = { km: 9.5, minutes: 14 };
const times = (routes: TransitRoute[], extra: Partial<HopTimes> = {}): HopTimes => ({
  drive,
  timetable: timetable(routes),
  ...extra,
});

describe("how long a drive takes", () => {
  it("allows for traffic and for getting a ride", () => {
    // About what ten kilometres takes across Tokyo, quiet to rush hour.
    expect(driveRange(drive)).toEqual({ low: 20, high: 40 });
    expect(driveRange(drive, "23:30").high).toBeLessThan(40);
  });
  it("doesn't add city traffic to an open road", () => {
    // Queenstown to Milford Sound: under four hours of empty road.
    expect(driveRange({ km: 287, minutes: 231 })).toEqual({ low: 235, high: 285 });
  });
  it("never makes a longer drive on the same road look quicker", () => {
    for (const speed of [25, 40, 60, 90]) {
      let before = { low: 0, high: 0 };
      for (let km = 1; km <= 260; km += 0.5) {
        const range = driveRange({ km, minutes: (km / speed) * 60 });
        expect(range.low).toBeGreaterThanOrEqual(before.low);
        expect(range.high).toBeGreaterThanOrEqual(before.high);
        expect(range.high).toBeGreaterThan(range.low);
        before = range;
      }
    }
  });
});

describe("which way the plan suggests", () => {
  const near = hop({ to: { coords: nearby, label: "Ameyoko" } });

  it("walks what this person would walk", () => {
    expect(wayFor(near, { walk: { km: 0.6, minutes: 8 } }, prefs)).toMatchObject({
      mode: "walk",
      time: { low: 8, high: 8 },
      loading: false,
    });
    // The street turns out longer than the limit: compare the other ways.
    const longer = wayFor(near, { walk: { km: 1.9, minutes: 25 } }, prefs);
    expect(longer).toMatchObject({ mode: null, loading: true });
  });

  it("takes the train when it's about as quick as a car, and says so", () => {
    expect(wayFor(hop(), times([route(32)]), prefs)).toMatchObject({
      mode: "transit",
      by: "plan",
      reason: "About as quick as a car",
      time: { low: 32, high: 32 },
    });
    expect(wayFor(hop(), times([route(18)]), prefs).reason).toBe("About 10 min faster than a car");
    expect(wayFor(hop(), times([route(48)]), prefs).reason).toBe(
      "About 20 min longer than a car, without the taxi fare",
    );
    // Where rides are cheap, twenty minutes longer isn't worth it.
    expect(wayFor(hop({ countryCode: "TH" }), times([route(48)]), prefs).mode).toBe("drive");
  });

  it("goes by car when public transport is much slower", () => {
    expect(wayFor(hop(), times([route(75)]), prefs)).toMatchObject({
      mode: "drive",
      reason: "About 45 min faster than public transport",
    });
    expect(wayFor(hop(), times([route(190)]), prefs).reason).toBe(
      "About 2 h 40 min faster than public transport",
    );
  });

  it("suggests nothing where no train time is known, rather than a taxi", () => {
    const unknown = times([]);
    expect(wayFor(hop(), unknown, prefs)).toMatchObject({ mode: null, loading: false });
    expect(wayFor(hop({ timetabled: false }), { drive }, prefs)).toMatchObject({
      mode: null,
      loading: false,
    });
    // Slow buses in a city whose metro is missing from the timetable say nothing either.
    expect(wayFor(hop({ gap: metro }), times([route(75)]), prefs).mode).toBeNull();
    expect(wayFor(hop({ gap: metro }), times([route(30)]), prefs).mode).toBe("transit");
  });

  it("counts the wait for a rare bus, once it's known when they go", () => {
    // Queenstown to Arrowtown: ready at 11:00, the bus goes at 11:32. By car 30 to 50 minutes.
    const known = {
      drive: { km: 19, minutes: 21 },
      timetable: timetable([route(31, { slack: 31 })], { exact: true }),
    };
    expect(driveRange(known.drive)).toEqual({ low: 30, high: 50 });
    expect(wayFor(hop(), known, prefs).reason).toBe(
      "About 10 min longer than a car, without the taxi fare",
    );
    const free = hop({ when: { time: "10:00", arrive: false, guess: true } });
    // Without a time nobody knows the wait, so nothing is said about it.
    expect(wayFor(free, known, prefs)).toMatchObject({ mode: "transit", reason: null });
  });

  it("minds a short walking limit on the way to the station too", () => {
    // British Museum to the Tower of London, with tired parents.
    const known = times([route(34, { walkMinutes: 24, longestWalk: 12 })]);
    expect(wayFor(hop(), known, { ...prefs, limitKm: 0.5 })).toMatchObject({
      mode: "drive",
      reason: "Public transport has a 12 min walk in it",
    });
    expect(wayFor(hop(), known, prefs).mode).toBe("transit");
    // A car that takes longer is no help.
    const jam = { ...known, drive: { km: 12, minutes: 30 } };
    expect(wayFor(hop(), jam, { ...prefs, limitKm: 0.5 }).mode).toBe("transit");
  });

  it("takes a route that fits between the two planned times, when one does", () => {
    // Ueno 09:40, Shinjuku 10:20: the easiest leaves at 09:37, another at 09:41.
    const early = route(40, { key: "A", slack: 3, leaves: "09:37" });
    const later = route(37, { key: "B", slack: 2, changes: 1, leaves: "09:41" });
    const at = (timeBefore: string, exact = true) =>
      wayFor(
        hop({ time: "10:20", timeBefore, when: { time: "10:20", arrive: true } }),
        { drive, timetable: timetable([early, later], { exact }) },
        prefs,
      ).route!.key;
    expect(at("09:00")).toBe("A");
    expect(at("09:40")).toBe("B");
    expect(at("09:55")).toBe("A");
    // Another day's minutes decide nothing.
    expect(at("09:40", false)).toBe("A");
  });

  it("goes by car when nothing runs any more", () => {
    const late = { drive, timetable: timetable([], { why: "late" }) };
    expect(wayFor(hop(), late, prefs)).toMatchObject({
      mode: "drive",
      reason: "No trains or buses around then",
    });
  });

  it("doesn't send anybody to a taxi for a short ride by metro or bus", () => {
    // 2 km, past this person's walk: half an hour on foot, 24 minutes by a direct bus.
    const twoKm = hop({ to: { coords: { lat: 35.6975, lng: 139.7745 }, label: "Akihabara" } });
    for (const minutes of [9, 13, 24]) {
      const known = { drive: { km: 2.4, minutes: 6 }, timetable: timetable([route(minutes)]) };
      const way = wayFor(twoKm, known, prefs);
      expect(way.mode).toBe("transit");
      // The open sheet knows the walk as well, and mustn't change its mind for it.
      expect(wayFor(twoKm, { ...known, walk: { km: 2.3, minutes: 20 } }, prefs).mode).toBe(
        way.mode,
      );
    }
  });

  it("never suggests a taxi between cities", () => {
    const osaka = hop({ to: { coords: { lat: 34.7, lng: 135.5 }, label: "Osaka" } });
    const far = { drive: { km: 500, minutes: 330 } };
    expect(wayFor(osaka, { ...far, timetable: timetable([]) }, prefs).mode).toBeNull();
    expect(wayFor(osaka, { ...far, timetable: timetable([route(190)]) }, prefs).mode).toBe(
      "transit",
    );
  });

  it("follows the day's setting only beyond the walk", () => {
    const byCar = { limitKm: 1.2, ride: "drive" as const };
    expect(wayFor(hop(), times([route(20)]), byCar)).toMatchObject({ mode: "drive", by: "day" });
    expect(wayFor(near, { walk: { km: 0.6, minutes: 8 } }, byCar).mode).toBe("walk");
    const byTrain = { limitKm: 1.2, ride: "transit" as const };
    expect(wayFor(hop({ timetabled: false }), {}, byTrain)).toMatchObject({
      mode: "transit",
      time: null,
      loading: false,
    });
  });

  it("prefers a traveller's own choice to everything else", () => {
    const choice: TravelChoice = { mode: "walk", from: ueno, to: shinjuku };
    const walked = wayFor(hop({ choice }), { walk: { km: 9.4, minutes: 125 } }, prefs);
    expect(walked).toMatchObject({ mode: "walk", by: "traveller", time: { low: 125, high: 125 } });

    const typed: TravelChoice = { ...choice, mode: "transit", minutes: 40 };
    expect(wayFor(hop({ choice: typed, timetabled: false }), {}, prefs)).toMatchObject({
      time: { low: 40, high: 40 },
      typed: true,
      loading: false,
    });
    // A chosen route keeps its lines and time even when the timetable isn't at hand.
    const byLine: TravelChoice = { ...choice, mode: "transit", route: "JY", minutes: 35 };
    expect(wayFor(hop({ choice: byLine }), {}, prefs)).toMatchObject({
      time: { low: 35, high: 35 },
      typed: false,
      lines: "JY",
      loading: false,
    });
  });

  it("goes by today's timetable for a chosen route, but never puts typed minutes on a line", () => {
    const choice: TravelChoice = { mode: "transit", from: ueno, to: shinjuku, minutes: 54 };
    const byLine = hop({ choice: { ...choice, route: "JY", lines: "Yamanote Line" } });
    expect(wayFor(byLine, times([route(20, { key: "G" }), route(36)]), prefs)).toMatchObject({
      time: { low: 36, high: 36 },
      route: { key: "JY" },
    });
    // It isn't there then: its own minutes, not another line's, and it says so.
    const ginza = route(20, { key: "G" });
    ginza.steps = ginza.steps.map((s) => ("vehicle" in s ? { ...s, name: "Ginza Line" } : s));
    expect(wayFor(byLine, times([ginza]), prefs)).toMatchObject({
      time: { low: 54, high: 54 },
      route: null,
      lines: "Yamanote Line",
      lost: "missing",
    });
    // Nothing runs at that hour: no minutes at all.
    const late = { drive, timetable: timetable([], { why: "late" }) };
    expect(wayFor(byLine, late, prefs)).toMatchObject({ time: null, lost: "late" });
    // Without a timetable its own minutes are all there is.
    expect(wayFor(byLine, { drive, timetable: null }, prefs)).toMatchObject({
      time: { low: 54, high: 54 },
      lost: null,
    });
    expect(wayFor(hop({ choice }), times([route(36)]), prefs)).toMatchObject({
      time: { low: 54, high: 54 },
      route: null,
      typed: true,
    });
  });
});

describe("a saved choice", () => {
  const choice: TravelChoice = { mode: "drive", from: ueno, to: shinjuku };
  it("belongs to its two points", () => {
    expect(choiceFor(choice, ueno, shinjuku)).toBe(choice);
    // The pin moved across the street.
    expect(choiceFor(choice, { lat: 35.7152, lng: 139.775 }, shinjuku)).toBe(choice);
    // Another hotel, or the stops in another order.
    expect(choiceFor(choice, nearby, shinjuku)).toBeNull();
    expect(choiceFor(choice, shinjuku, ueno)).toBeNull();
    expect(choiceFor(undefined, ueno, shinjuku)).toBeNull();
  });
});

describe("what is asked before anybody opens a hop", () => {
  it("asks only for what the suggestion needs", () => {
    const near = hop({ to: { coords: nearby, label: "Ameyoko" } });
    expect(needsFor(near, {}, prefs)).toEqual(["walk"]);
    expect(needsFor(near, { walk: { km: 0.6, minutes: 8 } }, prefs)).toEqual(["walk"]);
    expect(needsFor(near, { walk: { km: 2, minutes: 27 } }, prefs)).toEqual(["drive"]);
    expect(needsFor(hop(), {}, prefs)).toEqual(["drive"]);
    expect(needsFor(hop(), { drive }, prefs)).toEqual(["drive", "timetable"]);
    // How long a car takes shows whether a timetable looks poor, also when nobody drives.
    const byTrain = { ...prefs, ride: "transit" as const };
    expect(needsFor(hop(), {}, byTrain)).toEqual(["drive"]);
    expect(needsFor(hop(), { drive: null }, byTrain)).toEqual(["drive", "timetable"]);
    expect(needsFor(hop({ timetabled: false }), {}, byTrain)).toEqual(["timetable"]);
    const typed: TravelChoice = { mode: "transit", from: ueno, to: shinjuku, minutes: 40 };
    expect(needsFor(hop({ choice: typed }), {}, prefs)).toEqual([]);
    expect(needsFor(hop({ choice: { ...typed, route: "G" } }), { drive }, prefs)).toEqual([
      "drive",
      "timetable",
    ]);
    // Without a timetable, the length of the walk is the most useful thing to say.
    const past = hop({
      timetabled: false,
      to: { coords: { lat: 35.7025, lng: 139.7745 }, label: "Akihabara" },
    });
    expect(needsFor(past, {}, prefs)).toEqual(["drive", "walk"]);
    expect(needsFor(hop({ timetabled: false }), {}, prefs)).toEqual(["drive"]);
    // Nor where there is a timetable in the country, but nothing in it for this way.
    const ubud = { ...past, timetabled: true };
    expect(needsFor(ubud, { drive }, prefs)).toEqual(["drive", "timetable"]);
    expect(needsFor(ubud, times([]), prefs)).toEqual(["drive", "timetable", "walk"]);
    expect(needsFor(ubud, { drive, timetable: null }, prefs)).toContain("walk");
    expect(needsFor(ubud, times([route(20)]), prefs)).not.toContain("walk");
    const flight = hop({ to: { coords: { lat: 3.14, lng: 101.69 }, label: "Kuala Lumpur" } });
    expect(needsFor(flight, {}, prefs)).toEqual([]);
  });
});

describe("when to leave", () => {
  it("counts back from the slower end, with a little in hand", () => {
    expect(leaveBy("19:00", "transit", { low: 35, high: 35 })).toBe("18:15");
    expect(leaveBy("19:00", "drive", { low: 20, high: 40 })).toBe("18:15");
    expect(leaveBy("00:20", "walk", { low: 20, high: 20 })).toBe("23:55");
    expect(arriveAt("10:00", { low: 20, high: 32 })).toBe("10:35");
    expect(arriveAt("23:50", { low: 20, high: 20 })).toBe("00:10");
  });
  it("counts the wait for a rare bus", () => {
    // It gets there 45 minutes early, or leaves 40 minutes after they'd be ready.
    expect(leaveBy("13:00", "transit", { low: 28, high: 28 }, 45)).toBe("11:45");
    expect(arriveAt("14:00", { low: 30, high: 30 }, 40)).toBe("15:10");
    // Every few minutes: the usual ten in hand cover it.
    expect(leaveBy("13:00", "transit", { low: 28, high: 28 }, 4)).toBe("12:20");
  });
  it("only offers times that it won't complain about", () => {
    for (const mode of ["walk", "transit", "drive"] as const)
      for (let minutes = 1; minutes < 200; minutes += 1) {
        const needs = { low: minutes, high: minutes };
        for (const slack of [0, 30]) {
          const gap = minutesBetween("09:03", planFor("09:03", mode, needs, slack))!;
          expect([mode, minutes, slack, fits(gap, mode, needs, slack)]).toEqual([
            mode,
            minutes,
            slack,
            "fits",
          ]);
        }
      }
  });
  it("measures the gap between two times, over midnight too", () => {
    expect(minutesBetween("10:00", "11:30")).toBe(90);
    expect(minutesBetween("23:30", "00:15")).toBe(45);
    // The flight after midnight, at the end of a day out.
    expect(minutesBetween("15:00", "00:45")).toBe(585);
    // Out of order: somebody is still arranging the day.
    expect(minutesBetween("15:00", "11:00")).toBeNull();
  });
  it("knows which date a time on a night out is on", () => {
    const night = { dayDate: "2026-12-29", since: { time: "22:30", nextDay: false }, time: null };
    expect(dateAt(night, "23:15")).toBe("2026-12-29");
    expect(dateAt(night, "00:30")).toBe("2026-12-30");
    const after = { ...night, since: { time: "00:30", nextDay: true } };
    expect(dateAt(after, "09:00")).toBe("2026-12-30");
    // The day's first time: half past midnight is after it when it's planned late in the evening.
    const first = { dayDate: "2026-12-29", since: null };
    expect(dateAt({ ...first, time: "22:30" }, "00:30")).toBe("2026-12-30");
    expect(dateAt({ ...first, time: "09:00" }, "04:30")).toBe("2026-12-29");
    expect(dateAt({ ...night, dayDate: null }, "00:30")).toBeNull();
  });
  it("calls it too tight only when even the quickest doesn't fit", () => {
    expect(fits(15, "drive", { low: 20, high: 40 })).toBe("tight");
    expect(fits(30, "drive", { low: 20, high: 40 })).toBe("close");
    expect(fits(90, "drive", { low: 20, high: 40 })).toBe("fits");
    // Time enough, but the only bus that gets there in time has left by then.
    expect(fits(45, "transit", { low: 28, high: 28 }, 30)).toBe("missed");
  });
});

describe("the words in the plan", () => {
  const words = (h: Hop, t: HopTimes, p: Parameters<typeof wayFor>[2] = prefs, done = false) =>
    hopText(h, wayFor(h, t, p), t, { car: "taxi", limitKm: p.limitKm, done, canSave: true });

  it("says the way, the time and one thing more", () => {
    expect(words(hop(), times([route(32)]))).toEqual({
      main: "Train · about 32 min",
      sub: "Yamanote Line · About as quick as a car",
      warning: null,
    });
    const near = hop({ to: { coords: nearby, label: "Ameyoko" } });
    expect(words(near, { walk: { km: 0.6, minutes: 8 } })).toMatchObject({
      main: "Walk · 8 min",
      sub: "600 m",
    });
    expect(words(hop(), { drive }, { ...prefs, ride: "drive" })).toMatchObject({
      main: "Car or taxi · 20–40 min",
      sub: "9.5 km, usual traffic",
    });
  });

  it("is plain about a train time it doesn't know", () => {
    expect(words(hop({ timetabled: false }), { drive })).toMatchObject({
      main: "Too far to walk · about 6.7 km",
      sub: "Car or taxi 20–40 min, public transport not known",
    });
    // A little past the limit is still a walk, and nobody else tells them how long.
    const market = hop({
      timetabled: false,
      to: { coords: { lat: 35.7025, lng: 139.7745 }, label: "Akihabara" },
    });
    expect(
      words(market, { drive: { km: 1.9, minutes: 5 }, walk: { km: 1.7, minutes: 22 } }),
    ).toMatchObject({
      main: "22 min on foot · 1.7 km",
      sub: "Past the 1.2 km you'd walk. Car or taxi 10–20 min, public transport not known",
    });
    const byTrain = words(hop({ timetabled: false }), {}, { ...prefs, ride: "transit" });
    expect(byTrain.main).not.toMatch(/min/);
    expect(byTrain.sub).toBe("Time not known. Tap to check it and add it");
    // Offline, with nothing saved.
    const offline = words(hop(), { drive: null, timetable: null });
    expect(`${offline.main} ${offline.sub}`).not.toMatch(/\d min/);
  });

  it("says when to leave, or that it doesn't fit", () => {
    const at = (time: string, timeBefore: string | null) =>
      words(hop({ time, timeBefore, when: { time, arrive: true } }), times([route(32)]));
    expect(at("14:00", null).sub).toBe("Leave by 13:15 · Yamanote Line · About as quick as a car");
    expect(at("14:00", "11:00").warning).toBeNull();
    expect(at("14:00", "13:35").warning).toBe("Too tight: only 25 min between the two times");
    expect(at("14:00", "13:20").warning).toBe(
      "Little time to spare: only 40 min between the two times",
    );
    // No complaints about a day that's over, a stop that's done, or clocks that differ.
    const tight = { time: "14:00", timeBefore: "13:35", when: { time: "14:00", arrive: true } };
    expect(words(hop({ ...tight, past: true }), times([route(32)])).warning).toBeNull();
    expect(words(hop({ ...tight, clocksDiffer: true }), times([route(32)])).warning).toBeNull();
    expect(words(hop(tight), times([route(32)]), prefs, true).warning).toBeNull();
  });

  it("leaves in time for a rare bus, and says when it can't be caught", () => {
    const bus = route(30, { slack: 25, leaves: "13:05" });
    const at = (timeBefore: string | null, exact: boolean) =>
      words(hop({ time: "14:00", timeBefore, when: { time: "14:00", arrive: true } }), {
        drive,
        timetable: timetable([bus], { exact }),
      });
    expect(at("11:00", true).sub).toMatch(/^Leave by 13:05 · /);
    expect(at("13:10", true).warning).toBe("Too tight: to be there in time you'd leave at 13:05");
    // A typical day only shows that it's rare, not when it leaves.
    expect(at("11:00", false).sub).toMatch(/^Runs rarely, check the times · /);
    // Leaving at a planned time: when the next one goes. Around some time or other: that it's rare.
    const leaving = (guess: boolean) =>
      words(hop({ when: { time: "10:00", arrive: false, guess } }), {
        drive,
        timetable: timetable([bus], { exact: true }),
      }).sub;
    expect(leaving(false)).toMatch(/^Next one 10:06 · /);
    expect(leaving(true)).toMatch(/^Runs rarely, check the times · /);
  });

  it("names the last departure of all when none can be caught", () => {
    const routes = [
      route(40, { key: "A", slack: 12, leaves: "13:08" }),
      route(41, { key: "B", slack: 5, changes: 1, leaves: "13:14" }),
    ];
    const tight = { time: "14:00", timeBefore: "13:18", when: { time: "14:00", arrive: true } };
    expect(
      words(hop(tight), { drive, timetable: timetable(routes, { exact: true }) }).warning,
    ).toBe("Too tight: to be there in time you'd leave at 13:14");
  });

  it("promises nothing about a chosen route that isn't in the timetable any more", () => {
    const choice: TravelChoice = {
      mode: "transit",
      from: ueno,
      to: shinjuku,
      route: "KK",
      lines: "Keikyu Airport Line",
      minutes: 46,
    };
    const at = (known: HopTimes) =>
      words(hop({ choice, time: "04:30", when: { time: "04:30", arrive: true } }), known);
    const late = at({ drive, timetable: timetable([], { why: "late" }) });
    expect(late.main).not.toMatch(/min/);
    expect(late.warning).toBe("Nothing seems to run around 04:30. Tap to check");
    expect(at(times([route(30)]))).toEqual({
      main: "Public transport · about 46 min",
      sub: "Keikyu Airport Line · not among the ways found for 04:30, tap to compare",
      warning: null,
    });
    // A phone without the timetable still has its minutes.
    expect(at({ drive, timetable: null }).sub).toBe("Leave by 03:30 · Keikyu Airport Line");
  });

  it("says that nothing runs, also on a day that goes by public transport", () => {
    const night = hop({ time: "05:15", when: { time: "05:15", arrive: true } });
    const byTrain = { ...prefs, ride: "transit" as const };
    const late = { drive, timetable: timetable([], { why: "late" }) };
    const warning = "Nothing seems to run around 05:15. Tap to check";
    expect(words(night, late, byTrain)).toMatchObject({
      main: "Public transport · about 6.7 km",
      warning,
    });
    // The same for somebody who chose public transport without a route.
    const choice: TravelChoice = { mode: "transit", from: ueno, to: shinjuku };
    expect(words({ ...night, choice }, late).warning).toBe(warning);
    // Minutes somebody typed are their own: a night bus the timetable doesn't know.
    const typed = words({ ...night, choice: { ...choice, minutes: 50 } }, late);
    expect(typed).toMatchObject({ main: "Public transport · about 50 min", warning: null });
    const slow = { drive, timetable: timetable([], { why: "slower-than-walking" }) };
    expect(words(night, slow, byTrain)).toMatchObject({
      sub: "No quicker than walking then, tap to compare",
      warning: null,
    });
    // Without a timetable it still isn't known.
    expect(words(night, { drive, timetable: null }, byTrain).sub).toMatch(/^Time not known/);
  });

  it("gives no leaving time from another day's timetable standing in", () => {
    const stood = times([], { timetable: timetable([route(30)], { standIn: true }) });
    expect(words(hop({ time: "14:00", when: { time: "14:00", arrive: true } }), stood).sub).toMatch(
      /^Check that it runs that day · /,
    );
  });

  it("says how much of a route is on foot when that's a lot for them", () => {
    const known = times([route(39, { walkMinutes: 26, longestWalk: 14 })]);
    expect(words(hop(), known).sub).toBe("Yamanote Line · 26 min of it on foot");
    expect(words(hop(), known, { ...prefs, limitKm: 2 }).sub).toMatch(/car/);
  });

  it("never calls typed minutes the road's", () => {
    for (const mode of ["walk", "drive"] as const) {
      const choice: TravelChoice = { mode, from: ueno, to: shinjuku, minutes: 90 };
      const known = { drive, walk: { km: 9.4, minutes: 125 } };
      expect(words(hop({ choice }), known).sub).toBe("Time typed by a traveller");
    }
  });

  it("notices a day that can't work, though a stop in between has no time", () => {
    // Senso-ji 14:00, two stops without a time, lunch at 15:00.
    const known = { drive: { km: 12, minutes: 22 }, timetable: timetable([route(38)]) };
    const lunch = hop({
      time: "15:00",
      since: { time: "14:00", nextDay: false },
      when: { time: "15:00", arrive: true },
    });
    const at = (spent: number) =>
      hopText(lunch, wayFor(lunch, known, prefs), known, {
        car: "taxi",
        limitKm: 1.2,
        canSave: true,
        spent,
      });
    expect(at(20).warning).toBeNull();
    expect(at(25).warning).toBe("Too tight: not enough time to get here from the stop at 14:00");
  });

  it("asks nobody to choose for a day that's over", () => {
    const past = hop({ past: true });
    expect(words(past, { drive, timetable: null })).toEqual({
      main: "6.7 km apart",
      sub: "Car or taxi 20–40 min",
      warning: null,
    });
    expect(dayTotals([past], (h) => wayFor(h, { drive, timetable: null }, prefs))).toMatchObject({
      open: 0,
      ready: true,
    });
  });

  it("tells a flight from a hop", () => {
    const kl = hop({ to: { coords: { lat: 3.14, lng: 101.69 }, label: "Kuala Lumpur" } });
    expect(words(kl, {})).toMatchObject({
      main: "5,329 km away",
      sub: "Add your flight as a note",
    });
    // Done: there's nothing left to do, and never was anything to choose.
    expect(words({ ...kl, noted: true }, {}).sub).toBeNull();
    for (const ride of [null, "transit", "drive"] as const) {
      const way = wayFor(kl, {}, { ...prefs, ride });
      expect(way).toMatchObject({ mode: null, loading: false });
      expect(dayTotals([kl], () => way)).toMatchObject({ open: 0, ready: true });
    }
  });

  it("answers the time somebody tries out", () => {
    const by = (arrive: boolean, slack = 0, exact = true) =>
      whenText({ time: "14:00", arrive }, "transit", {
        time: { low: 35, high: 35 },
        route: route(35, { slack }),
        exact,
      });
    expect(by(false)).toBe("There about 14:35");
    expect(by(true)).toBe("Leave by 13:15");
    expect(by(false, 40)).toBe("There about 15:15");
    expect(by(true, 40, false)).toBeNull();
    expect(
      whenText({ time: "14:00", arrive: true }, "transit", {
        time: null,
        route: null,
        exact: false,
      }),
    ).toBeNull();
  });

  it("writes minutes and vehicles plainly", () => {
    expect(minutesText({ low: 125, high: 125 })).toBe("2 h 5 min");
    expect(minutesText({ low: 60, high: 60 })).toBe("1 h");
    expect(minutesText({ low: 50, high: 75 })).toBe("50 min to 1 h 15 min");
    expect(vehicleText(route(20))).toBe("Train");
    const [, ride] = route(20).steps;
    const steps = [ride!, { ...ride!, vehicle: "bus" as const }];
    expect(vehicleText(route(20, { steps: steps as TransitRoute["steps"] }))).toBe("Train and bus");
  });
});

describe("a day's hops", () => {
  const places = new Map(
    [
      place("p1", "Ueno Park", ueno.lat, ueno.lng),
      place("p2", "Ameyoko", nearby.lat, nearby.lng),
      place("p3", "Shinjuku Gyoen", shinjuku.lat, shinjuku.lng),
    ].map((p) => [p.id, p]),
  );
  const build = (stops: Stop[], extra: Partial<Parameters<typeof hopsOf>[1]> = {}) =>
    hopsOf(buildDayChain(stops, places, null).legs, {
      day: { date: "2027-03-10", destinationId: "dest-1" },
      stops,
      places,
      destinations: [destination("dest-1", "JP", "Tokyo")],
      fromDevice: false,
      now: new Date("2026-12-25T00:00:00Z"),
      ...extra,
    });

  it("knows both times, the usual hour and the zone", () => {
    const stops = [
      stop("s1", "d", 0, { placeId: "p1", time: "09:30" }),
      stop("s2", "d", 1, { placeId: "p2", time: "11:00" }),
      stop("s3", "d", 2, { placeId: "p3", slot: "dinner" }),
    ];
    const [one, two] = build(stops);
    expect(one).toMatchObject({
      fromStopId: "s1",
      timeBefore: "09:30",
      when: { time: "11:00", arrive: true },
      zone: "Asia/Tokyo",
      past: false,
    });
    expect(two!.when).toEqual({ time: "11:00", arrive: false });
    const [, alone] = build([stops[0]!, { ...stops[1]!, time: null }, stops[2]!]);
    expect(alone!.when).toEqual({ time: "18:30", arrive: false, guess: true });
    expect(build(stops, { now: new Date("2027-03-11T00:00:00Z") })[0]!.past).toBe(true);
  });

  it("looks up what comes after midnight on the next day", () => {
    const night = [
      stop("s1", "d", 0, { placeId: "p1", time: "22:30" }),
      stop("s2", "d", 1, { placeId: "p2", time: "00:15" }),
      stop("s3", "d", 2, { placeId: "p3" }),
    ];
    expect(build(night).map((h) => h.date)).toEqual(["2027-03-11", "2027-03-11"]);
    // Leaving before midnight, for a stop without a time, is still the day itself.
    const [first] = build([night[0]!, { ...night[1]!, time: null }]);
    expect(first!.date).toBe("2027-03-10");
    // The day isn't over until it's over there.
    expect(build(night, { now: new Date("2027-03-10T12:00:00Z") })[0]!.past).toBe(false);
  });

  it("never sends an evening's stops back to the morning", () => {
    const evening = [
      stop("s1", "d", 0, { placeId: "p1", time: "19:30" }),
      stop("s2", "d", 1, { placeId: "p2" }),
      stop("s3", "d", 2, { placeId: "p3" }),
    ];
    expect(build(evening).map((h) => h.when)).toEqual([
      { time: "19:30", arrive: false },
      { time: "19:30", arrive: false, guess: true },
    ]);
    const [, coffee] = build([...evening.slice(0, 2), { ...evening[2]!, slot: "coffee" }]);
    expect(coffee!.when.time).toBe("19:30");
    const free = evening.map((s) => ({ ...s, time: null }));
    expect(build(free)[1]!.when).toEqual({ time: "10:00", arrive: false, guess: true });
  });

  it("goes by a note with a time, too", () => {
    const at = (first: string) =>
      build([
        stop("s1", "d", 0, { placeId: "p1", time: first }),
        stop("n", "d", 1, { kind: "note", text: "Dinner with Aya", time: "21:30" }),
        stop("s2", "d", 2, { placeId: "p3" }),
      ])[0]!;
    for (const first of ["09:00", "18:00"])
      expect(at(first)).toMatchObject({
        date: "2027-03-10",
        when: { time: "21:30", arrive: false, guess: true },
      });
  });

  it("gets people to the station before an early flight, not at ten", () => {
    const flight = (time: string, slot: Stop["slot"] = null) =>
      build([
        stop("s1", "d", 0, { placeId: "p1" }),
        stop("s2", "d", 1, { placeId: "p2", slot }),
        stop("s3", "d", 2, { placeId: "p3", time }),
      ])[0]!.when;
    expect(flight("06:00")).toEqual({ time: "06:00", arrive: true, guess: true });
    expect(flight("06:00", "breakfast").time).toBe("06:00");
    expect(flight("14:00")).toEqual({ time: "10:00", arrive: false, guess: true });
    // A flight after midnight ends the day; it doesn't start it.
    expect(flight("00:45").time).toBe("10:00");
    // Dinner is after the last time planned, but not after the next one.
    const between = (next: string) =>
      build([
        stop("s0", "d", 0, { placeId: "p1", time: "13:00" }),
        stop("s1", "d", 1, { placeId: "p2" }),
        stop("s2", "d", 2, { placeId: "p3", slot: "dinner" }),
        stop("s3", "d", 3, { placeId: "p1", time: next }),
      ])[1]!.when.time;
    expect(between("20:00")).toBe("18:30");
    expect(between("00:45")).toBe("18:30");
    expect(between("16:00")).toBe("13:00");
  });

  it("keeps a night out open until people are home", () => {
    const night = [
      stop("s1", "d", 0, { placeId: "p1", time: "23:00" }),
      stop("s2", "d", 1, { placeId: "p2" }),
      stop("s3", "d", 2, { placeId: "p3", time: "01:30" }),
    ];
    // Five past midnight in Tokyo, on the 11th.
    const at = (now: string) => build(night, { now: new Date(now) }).map((h) => h.past);
    expect(at("2027-03-10T15:05:00Z")).toEqual([false, false]);
    expect(at("2027-03-11T00:00:00Z")).toEqual([true, false]);
    expect(at("2027-03-11T20:00:00Z")).toEqual([true, true]);
  });

  it("knows that the clocks differ over a border, and on which side they leave", () => {
    const over = new Map([
      ["p1", place("p1", "Hat Yai", 7.0, 100.47, { destinationId: "th" })],
      ["p2", place("p2", "Alor Setar", 6.12, 100.37, { destinationId: "my" })],
    ]);
    const stops = ["p1", "p2"].map((placeId, i) => stop(`s${i}`, "d", i, { placeId }));
    const [only] = hopsOf(buildDayChain(stops, over, null).legs, {
      day: { date: "2027-03-10", destinationId: "my" },
      stops,
      places: over,
      destinations: [destination("th", "TH", "Hat Yai"), destination("my", "MY", "Alor Setar")],
      fromDevice: false,
    });
    expect(only).toMatchObject({
      clocksDiffer: true,
      zone: "Asia/Kuala_Lumpur",
      zoneBefore: "Asia/Bangkok",
    });
  });

  it("knows whether a note stands between two stops", () => {
    const stops = [
      stop("s1", "d", 0, { placeId: "p1" }),
      stop("n", "d", 1, { kind: "note", text: "Flight MH88" }),
      stop("s2", "d", 2, { placeId: "p3" }),
      stop("s3", "d", 3, { placeId: "p2" }),
    ];
    expect(build(stops).map((h) => h.noted)).toEqual([true, false]);
  });

  it("adds up the travel since the last planned time", () => {
    const stops = [
      stop("s1", "d", 0, { placeId: "p1", time: "14:00" }),
      stop("s2", "d", 1, { placeId: "p2" }),
      stop("s3", "d", 2, { placeId: "p3", time: "15:00" }),
      stop("s4", "d", 3, { placeId: "p1" }),
    ];
    const hops = build(stops);
    const way = wayFor(hop(), times([route(32)]), prefs);
    expect([...spentBefore(hops, stops, () => way)]).toEqual([
      ["s2", 0],
      ["s3", 32],
      ["s4", 0],
    ]);
  });

  it("ignores a choice when a trip saved before this version has none", () => {
    const old = { ...stop("s2", "d", 1, { placeId: "p2" }) } as Partial<Stop>;
    delete old.travel;
    const stops = [stop("s1", "d", 0, { placeId: "p1" }), old as Stop];
    expect(build(stops)[0]!.choice).toBeNull();
  });

  it("adds up what the day asks of them", () => {
    const stops = ["p1", "p2", "p3"].map((placeId, i) => stop(`s${i}`, "d", i, { placeId }));
    const hops = build(stops);
    const known: HopTimes[] = [{ walk: { km: 0.6, minutes: 8 } }, times([route(32)])];
    const totals = dayTotals(hops, (h) => wayFor(h, known[hops.indexOf(h)]!, prefs));
    expect(totals).toMatchObject({
      moreWalking: false,
      transit: 1,
      drives: 0,
      open: 0,
      time: { low: 40, high: 40 },
      partial: false,
      ready: true,
    });
    // 600 m, and eleven minutes to and from the stations.
    expect(totals.walkKm).toBeCloseTo(0.6 + (11 / 60) * 4.5);
  });

  it("calls it a Grab only where Grab runs", () => {
    expect(carWord("MY")).toBe("Grab");
    expect(carWord("JP")).toBe("taxi");
  });
});

describe("opening a map app", () => {
  const from = { coords: { lat: 39.9075, lng: 116.39723 }, label: "Tian'anmen, East/West" };
  const to = { coords: { lat: 39.9163, lng: 116.3972 }, label: "Forbidden City" };
  const base = { city: "Beijing", from, to, fromHere: false };

  it("starts at the stop before when planning, and where they are on the day", () => {
    const [google] = mapLinks({ ...base, countryCode: "JP", mode: "transit" });
    expect(google!.app).toBe("Google Maps");
    expect(google!.url).toContain("origin=39.9075%2C116.39723");
    expect(google!.url).toContain("travelmode=transit");
    const [here] = mapLinks({ ...base, countryCode: "JP", mode: "walk", fromHere: true });
    expect(here!.url).not.toContain("origin");
  });

  it("opens China's own maps in China, on China's grid", () => {
    const links = mapLinks({ ...base, countryCode: "CN", mode: "transit" });
    expect(links.map((l) => l.app)).toEqual(["Amap", "Baidu Maps"]);
    const [amap, baidu] = links.map((l) => new URL(l.url));
    const [lng, lat, name] = amap!.searchParams.get("to")!.split(",");
    expect(Number(lng)).toBeGreaterThan(to.coords.lng + 0.005);
    expect(Number(lat)).toBeGreaterThan(to.coords.lat + 0.001);
    expect(name).toBe("Forbidden City");
    // A comma or slash in a name would shift everything after it.
    expect(amap!.searchParams.get("from")!.split(",")).toHaveLength(3);
    expect(amap!.searchParams.get("mode")).toBe("bus");
    // Baidu moves positions itself.
    expect(baidu!.searchParams.get("origin")).toMatch(/^latlng:39\.9075,116\.39723\|name:/);
    expect(baidu!.searchParams.get("coord_type")).toBe("wgs84");
  });

  it("moves a point by what Amap's own converter does", () => {
    // Amap's marker page moved this one to 116.397515,39.908751.
    const moved = toChinaGrid({ lat: 39.90735, lng: 116.391275 });
    expect(moved.lat).toBeCloseTo(39.908751, 4);
    expect(moved.lng).toBeCloseTo(116.397515, 4);
  });

  it("uses Korea's maps, and Google there only for public transport", () => {
    const korea = { ...base, countryCode: "KR", from, to };
    expect(mapLinks({ ...korea, mode: "walk" }).map((l) => l.app)).toEqual([
      "KakaoMap",
      "Naver Map",
    ]);
    const transit = mapLinks({ ...korea, mode: "transit" });
    expect(transit.map((l) => l.app)).toEqual(["KakaoMap", "Naver Map", "Google Maps"]);
    // Names keep out of the way of the address's own commas and slashes.
    expect(new URL(transit[0]!.url).pathname.split("/")).toHaveLength(6);
  });
});
