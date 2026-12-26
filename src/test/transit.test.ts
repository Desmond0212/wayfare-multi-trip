import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetTransitForTests,
  daysToAsk,
  findRoute,
  getTimetable,
  hasTimetable,
  isRide,
  gapAt,
  missingFrom,
  readItinerary,
  readPlan,
  rideName,
  savedTimetable,
  timeToAsk,
  type TransitAsk,
  type TransitRoute,
} from "@/lib/transit";
import { clockIn, momentIn, zoneAt } from "@/lib/zoned-time";
import { clearTripCopies } from "@/lib/trip-store";
import answers from "@/test/transit-answers.json";

// Real answers from Transitous, December 2026, trimmed to what Wayfare reads.
const shibuya = { lat: 35.659, lng: 139.7016 };
const asakusa = { lat: 35.7126, lng: 139.7966 };
const TOKYO = "Asia/Tokyo";
const rides = (route: TransitRoute) => route.steps.filter(isRide);

const journeys = {
  tokyo: { from: shibuya, to: asakusa, zone: TOKYO, at: "2026-12-29T01:00:00Z" },
  hongKong: {
    from: { lat: 22.2976, lng: 114.1722 },
    to: { lat: 22.3427, lng: 114.1936 },
    zone: "Asia/Hong_Kong",
    at: "2026-12-29T02:00:00Z",
  },
  seoul: {
    from: { lat: 37.5759, lng: 126.9768 },
    to: { lat: 37.5118, lng: 127.0592 },
    zone: "Asia/Seoul",
    at: "2026-12-29T01:00:00Z",
  },
  bangkok: {
    from: { lat: 13.7456, lng: 100.5341 },
    to: { lat: 13.7999, lng: 100.5503 },
    zone: "Asia/Bangkok",
    at: "2026-12-29T03:00:00Z",
  },
  osaka: {
    from: { lat: 34.7025, lng: 135.4959 },
    to: { lat: 34.6525, lng: 135.5063 },
    zone: TOKYO,
    at: "2026-12-29T01:00:00Z",
  },
  taipei: {
    from: { lat: 25.0478, lng: 121.517 },
    to: { lat: 25.0881, lng: 121.5242 },
    zone: "Asia/Taipei",
    at: "2026-12-08T02:00:00Z",
  },
};

function read(city: keyof typeof journeys) {
  const { at, ...journey } = journeys[city];
  return readPlan({ itineraries: answers[city] }, { ...journey, arrive: false }, new Date(at));
}

describe("reading a timetable answer", () => {
  it("puts the way with least bother first, though a change would save five minutes", () => {
    const [best, second] = read("tokyo").routes;
    expect(best).toMatchObject({ key: "G", minutes: 50, changes: 0 });
    expect(rides(best!).map(rideName)).toEqual(["Ginza Line"]);
    expect(rides(best!)[0]).toMatchObject({
      code: "G",
      vehicle: "metro",
      from: "Shibuya",
      to: "Tawaramachi",
      towards: "Asakusa",
      colour: "#ff9500",
      leaves: "10:07",
    });
    expect(second).toMatchObject({ minutes: 45, changes: 1 });
    expect(read("tokyo").routes.length).toBeLessThanOrEqual(3);
  });

  it.each(Object.keys(journeys) as (keyof typeof journeys)[])(
    "has steps that add up to the total in %s",
    (city) => {
      const { routes } = read(city);
      expect(routes.length).toBeGreaterThan(0);
      for (const route of routes) {
        const total = route.steps.reduce(
          (sum, s) => sum + (isRide(s) ? s.minutes + s.wait : s.walk),
          0,
        );
        expect(total).toBe(route.minutes);
        expect(
          route.steps.every((s) => (isRide(s) ? s.minutes >= 0 && s.wait >= 0 : s.walk > 0)),
        ).toBe(true);
        expect(route.changes).toBe(rides(route).length - 1);
      }
    },
  );

  it("names lines the way a traveller would look for them", () => {
    expect(rides(read("hongKong").routes[0]!).map(rideName)).toEqual([
      "Tsuen Wan Line",
      "Kwun Tong Line",
    ]);
    // Bangkok's names come in Thai and English; Seoul's buses are filed under trams.
    const [bts] = rides(read("bangkok").routes[0]!);
    expect(bts).toMatchObject({ from: "BTS Siam", to: "BTS Mo Chit", towards: "BTS Khu Khot" });
    expect(rideName(bts!)).toBe("Sukhumvit");
    expect(rides(read("seoul").routes[0]!).map(rideName)).toEqual(["Line 3", "Bus 301"]);
    // Osaka's timetable has a train's number where the line should be, and shouts its stations.
    const [jr] = rides(read("osaka").routes[0]!);
    expect(jr).toMatchObject({ code: null, from: "Osaka", to: "Shin-Imamiya", towards: "Nara" });
    expect(rideName(jr!)).toBe("Train towards Nara");
  });

  it("keeps a line's whole name when the company's is all there is to it", () => {
    const [first] = rides(readItinerary(answers.odaiba[0]!, TOKYO)!);
    expect(rideName(first!)).toBe("Yurikamome Line");
  });

  it("reads a way that starts inside a big building, and where the train goes", () => {
    // From the Petronas Towers: the walk out is marked "cancelled", which only a ride can be.
    expect(answers.petronas[0]!.legs[0]).toMatchObject({ mode: "WALK", cancelled: true });
    const route = readItinerary(answers.petronas[0]!, "Asia/Kuala_Lumpur")!;
    expect(route).toMatchObject({ minutes: 45, changes: 1 });
    // The timetable says "From Gombak to Putra Heights", the platform only its last stop.
    expect(rides(route)[0]).toMatchObject({ name: "Kelana Jaya Line", towards: "Putra Heights" });
    const legs = answers.petronas[0]!.legs.map((l) => ({ ...l, cancelled: l.mode !== "WALK" }));
    expect(readItinerary({ ...answers.petronas[0]!, legs }, "Asia/Kuala_Lumpur")).toBeNull();
  });

  it("keeps the route in the plan, also when others are less bother", () => {
    const ask = { from: shibuya, to: asakusa, arrive: false, zone: TOKYO };
    const at = new Date(journeys.tokyo.at);
    const all = readPlan({ itineraries: answers.tokyo }, ask, at).routes.map((r) => r.key);
    const itineraries = answers.tokyo.map((i, n) => {
      const slow = n === answers.tokyo.length - 1 ? 60 : 0;
      const endTime = new Date(Date.parse(i.endTime) + slow * 60_000).toISOString();
      const legs = i.legs.map((l, k) => (k === i.legs.length - 1 ? { ...l, endTime } : l));
      return { ...i, endTime, legs };
    });
    const few = readPlan({ itineraries }, ask, at).routes.map((r) => r.key);
    const left = readItinerary(itineraries.at(-1)!, TOKYO)!.key;
    expect(few).not.toContain(left);
    expect(all.length).toBeGreaterThan(0);
    const kept = readPlan({ itineraries }, { ...ask, wanted: { route: left } }, at).routes.map(
      (r) => r.key,
    );
    expect(kept).toEqual([...few, left]);
  });

  it("knows a saved route again when another timetable signs its lines differently", () => {
    const [route] = read("tokyo").routes;
    const [walk, metro, ...rest] = route!.steps;
    const found = (code: string | null, name: string | null): TransitRoute => ({
      ...route!,
      key: code ?? name!,
      steps: [walk!, { ...metro!, code, name } as TransitRoute["steps"][number], ...rest],
    });
    // Both real: Shinjuku to Shin-okachimachi, weeks ahead and in the week itself.
    const saved = { route: "E", lines: "Toei Ōedo Line" };
    const oedo = found("Oedo Line", "Oedo Line");
    expect(findRoute([found("G", "Ginza Line"), oedo], saved)).toBe(oedo);
    expect(findRoute([found("G", "Ginza Line")], saved)).toBeNull();
    // Its own sign first, and never a part of a name or number.
    const same = found("E", "Something Else");
    expect(findRoute([oedo, same], saved)).toBe(same);
    expect(findRoute([found("3", "Line 3")], { route: "13", lines: "Line 13" })).toBeNull();
    expect(
      findRoute([oedo], { route: "E>TX", lines: "Toei Ōedo Line, Tsukuba Express Line" }),
    ).toBe(null);
  });

  it("drops a bus that would have to fly", () => {
    // Bus 260 "takes" four minutes for five kilometres through Taipei.
    const { routes } = read("taipei");
    expect(answers.taipei[0]!.legs[1]!.displayName).toContain("260");
    expect(routes.some((r) => r.key.includes("260"))).toBe(false);
  });

  it("tells nothing found from nothing at that hour and no use at all", () => {
    const ask = { from: shibuya, to: asakusa, arrive: false, zone: TOKYO };
    expect(readPlan({ itineraries: [] }, ask, new Date())).toEqual({ routes: [] });
    // Asked at half past one at night, when the first train is hours away.
    const night = new Date("2026-12-28T16:30:00Z");
    expect(readPlan({ itineraries: answers.tokyo }, ask, night)).toEqual({
      routes: [],
      why: "late",
    });
    const near = { ...ask, to: { lat: 35.665, lng: 139.71 } };
    expect(readPlan({ itineraries: answers.tokyo }, near, new Date(journeys.tokyo.at)).why).toBe(
      "slower-than-walking",
    );
    expect(() => readPlan({}, ask, new Date())).toThrow();
  });

  it("refuses broken entries instead of showing them", () => {
    const [good] = answers.tokyo;
    expect(readItinerary({ ...good, endTime: "nonsense" }, TOKYO)).toBeNull();
    expect(readItinerary({ ...good, legs: [] }, TOKYO)).toBeNull();
    const legs = good!.legs.map((l) => (l.mode === "WALK" ? l : { ...l, mode: "TELEPORT" }));
    expect(readItinerary({ ...good, legs }, TOKYO)).toBeNull();
  });
});

describe("which day to ask about", () => {
  it("asks for the day itself only in its last week", () => {
    // 25 December 2026 is a Friday.
    expect(daysToAsk("2026-12-30", "2026-12-25")).toEqual(["2026-12-30", "2026-12-09"]);
    expect(daysToAsk("2026-12-25", "2026-12-25")[0]).toBe("2026-12-25");
    expect(daysToAsk("2026-12-31", "2026-12-25")[0]).toBe("2026-12-31");
    // A Wednesday in March: next week's Wednesday stands in for it.
    expect(daysToAsk("2027-03-10", "2026-12-25")).toEqual(["2026-12-30", "2026-12-09"]);
    // Same weekday as today: a week from now, not today.
    expect(daysToAsk("2027-03-11", "2026-12-24")[0]).toBe("2026-12-31");
    // Christmas and New Year aren't typical of any weekday, unless they are the day itself.
    expect(daysToAsk("2027-03-12", "2026-12-26")).toEqual(["2027-01-08", "2026-12-18"]);
    expect(daysToAsk("2027-03-12", "2027-01-09")).toEqual(["2027-01-15", "2026-12-18"]);
    expect(daysToAsk("2027-01-01", "2026-12-26")[0]).toBe("2027-01-01");
    // No date yet: a Wednesday.
    expect(daysToAsk(null, "2026-12-25")[0]).toBe("2026-12-30");
  });

  it("lets one daytime answer stand for the whole of a typical day", () => {
    expect(timeToAsk("09:45", false)).toBe("11:00");
    expect(timeToAsk("20:59", false)).toBe("11:00");
    expect(timeToAsk("23:45", false)).toBe("23:30");
    expect(timeToAsk("05:10", false)).toBe("05:00");
    expect(timeToAsk("09:45", true)).toBe("09:45");
  });
});

describe("asking for a timetable", () => {
  const now = Date.parse("2026-12-25T04:00:00Z");
  const ask: TransitAsk = {
    from: shibuya,
    to: asakusa,
    date: "2027-03-10",
    time: "10:00",
    arrive: false,
    zone: TOKYO,
  };
  const fetchMock = vi.fn<(url: string) => Promise<Response>>();
  /** The recorded answer, moved to the moment that was asked for. */
  const tokyoAt = (url: string) => {
    const asked = Date.parse(new URL(url).searchParams.get("time")!);
    const by = asked - Date.parse(journeys.tokyo.at);
    const text = JSON.stringify(answers.tokyo).replace(/\d{4}-\d\d-\d\dT[\d:]+Z/g, (t) =>
      new Date(Date.parse(t) + by).toISOString(),
    );
    return Response.json({ itineraries: JSON.parse(text) });
  };
  const days = () =>
    fetchMock.mock.calls.map(([url]) => new URL(url).searchParams.get("time")!.slice(0, 10));
  /** What's left when the trains are missing: a bus, `later` minutes slower than the train. */
  const busAt = async (url: string, later = 40) => {
    const answer = (await tokyoAt(url).json()) as { itineraries: typeof answers.tokyo };
    const [first] = answer.itineraries;
    const endTime = new Date(Date.parse(first!.endTime) + later * 60_000).toISOString();
    const legs = first!.legs.map((l, i) => ({
      ...l,
      ...(l.mode === "WALK" ? {} : { mode: "BUS", displayName: "63", routeShortName: "63" }),
      ...(i === first!.legs.length - 1 ? { endTime } : {}),
    }));
    return Response.json({ itineraries: [{ ...first!, endTime, legs }] });
  };

  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ["Date"] });
    localStorage.clear();
    __resetTransitForTests();
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.useRealTimers());

  it("asks about the same weekday next week for a trip in March, and keeps the answer", async () => {
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    const found = await getTimetable(ask);
    expect(found).toMatchObject({ date: "2026-12-30", exact: false });
    expect(found!.routes[0]!.key).toBe("G");
    const url = new URL(fetchMock.mock.calls[0]![0]);
    expect(url.origin + url.pathname).toBe("https://api.transitous.org/api/v6/plan");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      fromPlace: "35.65900,139.70160",
      toPlace: "35.71260,139.79660",
      time: "2026-12-30T02:00:00Z",
      timetableView: "false",
      detailedLegs: "false",
    });
    // Another time that day, or another page, needs no new request.
    await getTimetable({ ...ask, time: "15:00", arrive: true });
    __resetTransitForTests();
    await getTimetable(ask);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("looks three weeks back when next week has nothing, or something poor", async () => {
    fetchMock.mockImplementation(async (url) =>
      url.includes("2026-12-09") ? tokyoAt(url) : Response.json({ itineraries: [] }),
    );
    expect(await getTimetable(ask)).toMatchObject({ date: "2026-12-09", exact: false });
    expect(days()).toEqual(["2026-12-30", "2026-12-09"]);

    // A metro whose timetable ends at New Year leaves a bus that takes far longer.
    __resetTransitForTests();
    localStorage.clear();
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url) =>
      url.includes("2026-12-09") ? tokyoAt(url) : busAt(url),
    );
    expect(await getTimetable({ ...ask, poorAbove: 55 })).toMatchObject({ date: "2026-12-09" });
  });

  it("keeps the day's own timetable, however slow, unless its trains are missing", async () => {
    const soon = { ...ask, date: "2026-12-29", time: "15:00", arrive: true, poorAbove: 40 };
    // Trains run, only slowly, as on a holiday: that's the truth, and nobody else is asked.
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    expect(await getTimetable(soon)).toMatchObject({ date: "2026-12-29", exact: true });
    expect(days()).toEqual(["2026-12-29"]);

    // The hourly bus runs both days; three weeks back it only happened to suit the hour better.
    fetchMock.mockReset().mockImplementation((url) => busAt(url, url.includes("12-08") ? 0 : 20));
    const bus = await getTimetable({ ...soon, time: "15:10" });
    expect(bus).toMatchObject({ date: "2026-12-29", exact: true, compared: true });
    expect(days()).toEqual(["2026-12-29", "2026-12-08"]);
    // At the same hour, or it would be another bus.
    expect(fetchMock.mock.calls[1]![0]).toContain("time=2026-12-08T06:10:00Z&arriveBy=true");

    // No trains at all, as when a city's metro drops out: an earlier day says more, and says so.
    fetchMock
      .mockReset()
      .mockImplementation(async (url) => (url.includes("12-08") ? tokyoAt(url) : busAt(url)));
    const metro = await getTimetable({ ...soon, time: "15:20" });
    expect(metro).toMatchObject({ date: "2026-12-08", exact: false, standIn: true });
    expect(metro!.routes[0]!.key).toBe("G");
  });

  it("believes the day's own trains when they're only slower than walking", async () => {
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    const near = { ...ask, to: { lat: 35.665, lng: 139.71 }, date: "2026-12-29", time: "15:00" };
    expect(await getTimetable(near)).toMatchObject({
      date: "2026-12-29",
      exact: true,
      why: "slower-than-walking",
      hasTrains: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("looks further around a pin that has no stop near it", async () => {
    const nowhere = { itineraries: [], debugOutput: { n_start_offsets: 0, n_dest_offsets: 11 } };
    fetchMock.mockImplementation(async (url) =>
      url.includes("radius=900") ? tokyoAt(url) : Response.json(nowhere),
    );
    const found = await getTimetable(ask);
    expect(found).toMatchObject({ date: "2026-12-30", roughWalks: true });
    expect(found!.routes[0]!.key).toBe("G");
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Still no stop: no other day has one either, so that's all that is asked.
    fetchMock.mockReset().mockImplementation(async () => Response.json(nowhere));
    expect((await getTimetable({ ...ask, date: "2027-03-11" }))!.routes).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await getTimetable({ ...ask, date: "2027-03-11" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("means leaving by the clocks of the place they leave", async () => {
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    const over = { ...ask, date: "2026-12-29", leaveZone: "Asia/Bangkok" };
    await getTimetable(over);
    await getTimetable({ ...over, arrive: true });
    expect(fetchMock.mock.calls[0]![0]).toContain("time=2026-12-29T03:00:00Z");
    expect(fetchMock.mock.calls[1]![0]).toContain("time=2026-12-29T01:00:00Z");
  });

  it("keeps next week's when three weeks back is no better", async () => {
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    expect(await getTimetable({ ...ask, poorAbove: 20 })).toMatchObject({ date: "2026-12-30" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("compares a slow answer later when it couldn't be compared at first", async () => {
    const byDay = (past: (url: string) => Response | Promise<Response>) =>
      fetchMock.mockImplementation(async (url) =>
        url.includes("2026-12-09") ? past(url) : busAt(url),
      );
    // First without knowing how long a car takes, so nothing looks poor.
    byDay(tokyoAt);
    expect(await getTimetable(ask)).toMatchObject({ date: "2026-12-30" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // Then the older timetable can't be reached.
    byDay(() => new Response("", { status: 503 }));
    expect(await getTimetable({ ...ask, poorAbove: 55 })).toMatchObject({ date: "2026-12-30" });
    // Four days later it can: only that one is asked for.
    vi.setSystemTime(now + 4 * 86_400_000);
    fetchMock.mockClear();
    byDay(tokyoAt);
    __resetTransitForTests();
    expect(await getTimetable({ ...ask, poorAbove: 55 })).toMatchObject({ compared: true });
    expect(days()).toEqual(["2026-12-09"]);
  });

  it("asks for the day and hour themselves in the last week", async () => {
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    const soon = { ...ask, date: "2026-12-29", time: "12:30", arrive: true };
    expect(await getTimetable(soon)).toMatchObject({ date: "2026-12-29", exact: true });
    expect(fetchMock.mock.calls[0]![0]).toContain("time=2026-12-29T03:30:00Z&arriveBy=true");
  });

  it("still shows a day's own timetable once the day is over", async () => {
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    const today = { ...ask, date: "2026-12-25", time: "14:30" };
    await getTimetable(today);
    vi.setSystemTime(now + 86_400_000);
    __resetTransitForTests();
    expect(savedTimetable(today)).toMatchObject({ date: "2026-12-25", exact: true });
    // Also on the way home after midnight, when nobody has called it a day yet.
    fetchMock.mockClear();
    expect(await getTimetable(today)).toMatchObject({ date: "2026-12-25", exact: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("takes even the day itself as typical while the time zone is a guess", async () => {
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    const soon = { ...ask, date: "2026-12-29", time: "12:30", arrive: true, zoneGuessed: true };
    expect(await getTimetable(soon)).toMatchObject({ exact: false });
    expect(await getTimetable({ ...soon, zoneGuessed: false })).toMatchObject({ exact: true });
  });

  it("writes nothing down about a way from where the phone is, nor after signing out", async () => {
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    await getTimetable(ask, { keep: false });
    expect(JSON.stringify({ ...localStorage })).not.toContain("35.659");
    await getTimetable(ask, { keep: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await getTimetable({ ...ask, date: "2027-03-11" });
    const kept = Object.keys(JSON.parse(localStorage.getItem("wayfare:transit")!) as object);
    expect(kept).toHaveLength(1);

    const late = getTimetable({ ...ask, date: "2027-03-12" });
    clearTripCopies();
    await late;
    expect(localStorage.getItem("wayfare:transit")).toBeNull();
    await getTimetable({ ...ask, date: "2027-03-13" });
    const next = Object.keys(JSON.parse(localStorage.getItem("wayfare:transit")!) as object);
    expect(next).toHaveLength(1);
  });

  it("is null when nothing can be asked, but shows an older copy when there is one", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await getTimetable(ask)).toBeNull();
    // Right after that, the rest of the day's legs don't each wait for it to fail.
    expect(await getTimetable({ ...ask, date: "2027-03-11" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    __resetTransitForTests();
    fetchMock.mockReset().mockImplementation(async (url) => tokyoAt(url));
    await getTimetable(ask);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    vi.setSystemTime(now + 60 * 86_400_000);
    __resetTransitForTests();
    const old = await getTimetable(ask);
    expect(old).toMatchObject({ date: "2026-12-30", exact: false, stale: true });
    // Only this answer is marked, not the copy.
    expect(localStorage.getItem("wayfare:transit")).not.toContain("stale");
    // In the last week, too: a typical day beats nothing.
    vi.setSystemTime(Date.parse("2027-03-08T00:00:00Z"));
    __resetTransitForTests();
    expect(await getTimetable(ask)).toMatchObject({ date: "2026-12-30", exact: false });
    expect(savedTimetable(ask)).toMatchObject({ date: "2026-12-30" });
  });

  it("stops asking for a while when told it's too much, until somebody insists", async () => {
    fetchMock.mockImplementation(async () => new Response("", { status: 429 }));
    expect(await getTimetable(ask)).toBeNull();
    expect(await getTimetable({ ...ask, date: "2027-03-11" })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockImplementation(async (url) => tokyoAt(url));
    expect(await getTimetable(ask, { force: true })).not.toBeNull();
  });

  it("never has more than two requests on their way", async () => {
    let running = 0;
    let most = 0;
    fetchMock.mockImplementation(async (url) => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      running -= 1;
      return tokyoAt(url);
    });
    const dates = ["08", "09", "10", "11", "12"].map((d) => `2027-03-${d}`);
    await Promise.all(dates.map((date) => getTimetable({ ...ask, date })));
    expect(most).toBe(2);
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
});

describe("known gaps", () => {
  it("doesn't ask where there is no timetable worth having", () => {
    expect(["CN", "SG", "VN"].some(hasTimetable)).toBe(false);
    expect(["JP", "KR", "MY", undefined].every(hasTimetable)).toBe(true);
  });
  it("knows where the metro is missing", () => {
    const barcelona = gapAt({ lat: 41.4036, lng: 2.1744 });
    const { routes } = read("tokyo");
    const byBus = routes.map((r) => ({
      ...r,
      steps: r.steps.map((s) => (isRide(s) ? { ...s, vehicle: "bus" as const } : s)),
    }));
    expect(missingFrom(barcelona, byBus)).toBe("the metro");
    // This time it does have the metro.
    expect(missingFrom(barcelona, routes)).toBeNull();
    expect(missingFrom(gapAt(shibuya), byBus)).toBeNull();
    // Osaka has its own trains; only Kyoto lacks its buses.
    expect(gapAt(journeys.osaka.from)).toBeNull();
  });
});

describe("clock times in the trip's place", () => {
  it("turns a local time into a moment, and back", () => {
    const at = momentIn(TOKYO, "2027-03-10", "09:30");
    expect(at.toISOString()).toBe("2027-03-10T00:30:00.000Z");
    expect(clockIn(TOKYO, at)).toBe("09:30");
    // Either side of the change to summer time in Paris, 28 March 2027.
    expect(momentIn("Europe/Paris", "2027-03-27", "10:00").getUTCHours()).toBe(9);
    expect(momentIn("Europe/Paris", "2027-03-28", "10:00").getUTCHours()).toBe(8);
    expect(clockIn(TOKYO, momentIn(TOKYO, "2027-03-10", "00:05"))).toBe("00:05");
  });
  it("uses a country's zone, or the longitude where it has several", () => {
    expect(zoneAt("JP", null, shibuya)).toEqual({ zone: "Asia/Tokyo", guessed: false });
    expect(zoneAt("US", null, { lat: 34.05, lng: -118.24 })).toEqual({
      zone: "Etc/GMT+8",
      guessed: true,
    });
    expect(clockIn("Etc/GMT+8", new Date("2026-12-29T18:00:00Z"))).toBe("10:00");
  });
});
