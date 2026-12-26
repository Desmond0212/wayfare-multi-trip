import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TripProvider, useTrip } from "@/components/trip/TripContext";
import type { Destination, Stop } from "@/lib/model";
import { loadHop } from "@/hooks/use-hop-times";
import { __resetRoutingForTests } from "@/lib/routing";
import { __resetTransitForTests, getTimetable } from "@/lib/transit";
import type { Hop } from "@/lib/travel";
import { clearTripCopies, type TripSnapshot } from "@/lib/trip-store";
import { Route as PlanRoute } from "@/routes/trips.$tripId.plan";
import { day, destination, place, renderInTrip, snapshot, stop } from "@/test/plan-fixtures";
import answers from "@/test/transit-answers.json";

vi.mock("@/components/map/LazyTripMap", () => ({
  LazyRouteMap: ({ label }: { label: string }) => <div role="img" aria-label={label} />,
}));

const Plan = PlanRoute.options.component!;
const shibuya = place("p1", "Shibuya", 35.659, 139.7016);
const asakusa = place("p2", "Asakusa", 35.7126, 139.7966);
const nearby = place("p3", "Miyashita Park", 35.662, 139.702);

const journey = {
  mode: "transit" as const,
  from: { lat: 35.659, lng: 139.7016 },
  to: { lat: 35.7126, lng: 139.7966 },
};

let asked: URL[] = [];
const transitAsks = () => asked.filter((url) => url.hostname === "api.transitous.org");

/** The recorded timetable, with every trip `slower` minutes longer. */
function tokyo(slower: number) {
  const later = (time: string) => new Date(Date.parse(time) + slower * 60_000).toISOString();
  return answers.tokyo.map((itinerary) => ({
    ...itinerary,
    endTime: later(itinerary.endTime),
    legs: itinerary.legs.map((leg, i) =>
      i === itinerary.legs.length - 1 ? { ...leg, endTime: later(leg.endTime) } : leg,
    ),
  }));
}

interface Services {
  offline?: boolean;
  trains?: boolean;
  /** Transitous answers, but with an error. */
  trouble?: boolean;
  slower?: number;
  /** Nobody answers before this is over. */
  wait?: Promise<void>;
  /** What the weather service calls the city's time zone. */
  zone?: string;
}

/** The outside services: walks at 4.5 km/h, drives as given, and Tokyo's recorded timetable. */
function services({
  offline = false,
  trains = true,
  trouble = false,
  slower = 0,
  wait,
  zone,
}: Services = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input, "https://wayfare.test");
      asked.push(url);
      if (offline) throw new TypeError("offline");
      await wait;
      if (url.hostname === "api.transitous.org" && trouble)
        return new Response("", { status: 503 });
      if (url.hostname === "api.transitous.org")
        return Response.json({ itineraries: trains ? tokyo(slower) : [] });
      if (url.hostname === "api.open-meteo.com" && zone)
        return Response.json({
          timezone: zone,
          daily: {
            time: ["2026-12-27"],
            weather_code: [0],
            temperature_2m_max: [30],
            temperature_2m_min: [22],
          },
        });
      if (url.hostname === "routing.openstreetmap.de") {
        const car = url.pathname.includes("routed-car");
        const near = url.pathname.includes("139.702,");
        const [km, minutes] = near ? [0.6, 8] : car ? [10, 18] : [12, 160];
        return Response.json({
          code: "Ok",
          routes: [{ distance: km * 1000, duration: minutes * 60 }],
        });
      }
      throw new TypeError("offline");
    }),
  );
}

function trip(stops: Stop[], extra: Partial<TripSnapshot> = {}): TripSnapshot {
  return snapshot({
    days: [
      day("d1", 0, { date: "2026-12-29" }),
      day("d2", 1),
      day("d3", 2, { destinationId: "x" }),
    ],
    places: [shibuya, asakusa, nearby],
    stops,
    ...extra,
  });
}

const toAsakusa = (extra: Partial<Stop> = {}) => [
  stop("s1", "d1", 0, { placeId: "p1", time: "10:00" }),
  stop("s2", "d1", 1, { placeId: "p2", ...extra }),
];

async function show(first: TripSnapshot) {
  let update: (snap: TripSnapshot) => void = () => {};
  function Host() {
    const given = useTrip();
    const [snap, setSnap] = useState(first);
    update = setSnap;
    return (
      <TripProvider value={{ ...given, trip: snap }}>
        <Plan />
      </TripProvider>
    );
  }
  const { element, value } = renderInTrip(() => <Host />, first, {
    path: "/trips/$tripId/plan",
    initial: "/trips/trip-1/plan",
  });
  render(element);
  await screen.findByRole("heading", { name: "Plan" });
  // In an object: the fake actions answer to any name, so a promise would take them for one.
  return { actions: value.actions, rerender: (snap: TripSnapshot) => act(() => update(snap)) };
}

const row = () => screen.findByRole("button", { name: /Ways to get to/ });
async function openSheet() {
  fireEvent.click(await row());
  return within(await screen.findByRole("dialog"));
}

beforeEach(() => {
  // Two days before the trip: near enough for the day's own timetable. The clock keeps running.
  const RealDate = Date;
  const ahead = RealDate.parse("2026-12-27T01:00:00Z") - RealDate.now();
  vi.stubGlobal(
    "Date",
    class extends RealDate {
      constructor(...args: [] | [string | number | Date]) {
        super(args.length ? args[0] : RealDate.now() + ahead);
      }
      static override now = () => RealDate.now() + ahead;
    },
  );
  localStorage.clear();
  __resetRoutingForTests();
  __resetTransitForTests();
  asked = [];
  services();
});
afterEach(() => vi.unstubAllGlobals());

describe("Getting from stop to stop", () => {
  it("suggests the train where that's best, with its line and why", async () => {
    await show(trip(toAsakusa()));
    expect(await screen.findByText("Train · about 50 min")).toBeInTheDocument();
    expect(screen.getByText(/^Ginza Line · /)).toBeInTheDocument();
    expect(screen.getByText("1 by public transport")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Transitous/ })).toHaveAttribute(
      "href",
      "https://transitous.org/sources/",
    );
    const directions = screen.getByRole("link", { name: /Directions to Asakusa in Google Maps/ });
    expect(directions.getAttribute("href")).toContain("travelmode=transit");
  });

  it("walks what's close, and asks nobody about trains for it", async () => {
    await show(
      trip([stop("s1", "d1", 0, { placeId: "p1" }), stop("s2", "d1", 1, { placeId: "p3" })]),
    );
    expect(await screen.findByText("Walk · 8 min")).toBeInTheDocument();
    expect(transitAsks()).toEqual([]);
    expect(asked.some((url) => url.pathname.includes("routed-car"))).toBe(false);
  });

  it("compares the three ways and saves the one an editor picks", async () => {
    const { actions } = await show(trip(toAsakusa()));
    await screen.findByText("Train · about 50 min");
    const sheet = await openSheet();
    expect(await sheet.findByRole("tab", { name: /Walk 2 h 40 min/ })).toBeInTheDocument();
    const train = sheet.getByRole("tab", { name: /Public transport 50 min Suggested/ });
    expect(train).toHaveAttribute("aria-selected", "true");
    expect(sheet.getByText(/^There about 10:/)).toBeInTheDocument();
    expect(sheet.getByText(/Timetable for Tue 29 Dec/)).toBeInTheDocument();

    const car = sheet.getByRole("tab", { name: /Car or taxi/ });
    fireEvent.mouseDown(car, { button: 0 });
    fireEvent.click(sheet.getByRole("button", { name: "Go by car or taxi" }));
    expect(actions.updateStop).toHaveBeenCalledWith("s2", {
      travel: {
        mode: "drive",
        from: { lat: 35.659, lng: 139.7016 },
        to: { lat: 35.7126, lng: 139.7966 },
      },
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("saves the very route that was picked, with its minutes", async () => {
    const { actions } = await show(trip(toAsakusa()));
    await screen.findByText("Train · about 50 min");
    const sheet = await openSheet();
    const routes = within(await sheet.findByRole("list", { name: "Routes" }));
    const other = routes.getByRole("button", { name: /1 change.*45 min/ });
    expect(other).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(other);
    expect(other).toHaveAttribute("aria-expanded", "true");
    fireEvent.click(sheet.getByRole("button", { name: "Take this route" }));
    const { travel } = vi.mocked(actions.updateStop).mock.calls[0]![1];
    expect(travel).toMatchObject({ mode: "transit", minutes: 45 });
    expect(travel!.route).not.toBe("G");
    // In words too, for a phone that hasn't got the timetable.
    expect(travel!.lines).toMatch(/ Line, /);
  });

  it("offers a route over minutes somebody typed, once it's tapped", async () => {
    const { actions } = await show(trip(toAsakusa({ travel: { ...journey, minutes: 90 } })));
    expect(await screen.findByText("Public transport · about 1 h 30 min")).toBeInTheDocument();
    expect(screen.getByText("Time typed by a traveller")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Transitous/ })).not.toBeInTheDocument();
    const sheet = await openSheet();
    const routes = within(await sheet.findByRole("list", { name: "Routes" }));
    expect(sheet.getByRole("tab", { name: /Public transport 1 h 30 min/ })).toBeInTheDocument();
    expect(sheet.getByRole("button", { name: "In the plan" })).toBeInTheDocument();
    fireEvent.click(routes.getByRole("button", { name: /no changes.*50 min/ }));
    expect(sheet.getByRole("tab", { name: /Public transport 50 min/ })).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("button", { name: "Take this route" }));
    expect(actions.updateStop).toHaveBeenCalledWith("s2", {
      travel: { ...journey, route: "G", lines: "Ginza Line", minutes: 50 },
    });
  });

  it("keeps a chosen route's name, walking and credit after a reload", async () => {
    const travel = { ...journey, route: "G", lines: "Ginza Line", minutes: 12 };
    await show(trip(toAsakusa({ travel })));
    // Its time is the timetable's for that day, not the one from when it was chosen.
    expect(await screen.findByText("Train · about 50 min")).toBeInTheDocument();
    expect(screen.getByText(/m on foot$/)).not.toHaveTextContent("At least");
    expect(screen.getByRole("link", { name: /Transitous/ })).toBeInTheDocument();
    cleanup();

    __resetTransitForTests();
    localStorage.clear();
    services({ offline: true });
    await show(trip(toAsakusa({ travel })));
    expect(await screen.findByText("Public transport · about 12 min")).toBeInTheDocument();
    expect(screen.getByText("Ginza Line")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Transitous/ })).toBeInTheDocument();
  });

  it("shows a choice on the plan and lets it go back to the suggestion", async () => {
    const travel = { ...journey, mode: "drive" as const };
    const { actions } = await show(trip(toAsakusa({ travel })));
    expect(await screen.findByText(/^Car or taxi · \d+–\d+ min$/)).toBeInTheDocument();
    expect(transitAsks()).toEqual([]);
    const sheet = await openSheet();
    expect(sheet.getByRole("button", { name: "In the plan" })).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("button", { name: "Use the suggestion" }));
    expect(actions.updateStop).toHaveBeenCalledWith("s2", { travel: null });
  });

  it("tries another time without touching the plan, then plans it when asked", async () => {
    const { actions } = await show(trip(toAsakusa()));
    await screen.findByText("Train · about 50 min");
    const sheet = await openSheet();
    const before = transitAsks().length;
    fireEvent.change(sheet.getByLabelText("Time"), { target: { value: "10:05" } });
    await waitFor(() => expect(transitAsks().length).toBe(before + 1), { timeout: 2000 });
    expect(actions.updateStop).not.toHaveBeenCalled();
    fireEvent.click(await sheet.findByRole("button", { name: /Plan to be there at 1\d:\d\d/ }));
    const { time } = vi.mocked(actions.updateStop).mock.calls[0]![1];
    expect(time).toMatch(/^1[01]:\d[05]$/);
    cleanup();
    // The plan has no complaints about a time it offered itself.
    await show(trip(toAsakusa({ time: time! })));
    expect(await screen.findByText(/^Leave by /)).toBeInTheDocument();
  });

  it("doesn't offer to plan leaving a place the moment they get there", async () => {
    await show(trip(toAsakusa()));
    await screen.findByText("Train · about 50 min");
    const sheet = await openSheet();
    expect(sheet.getByText(/^There about /)).toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: /Plan to be/ })).not.toBeInTheDocument();
  });

  it("takes a route's minutes at the planned time, not at one being tried", async () => {
    const { actions } = await show(trip(toAsakusa()));
    await screen.findByText("Train · about 50 min");
    services({ slower: 5 });
    const sheet = await openSheet();
    fireEvent.change(sheet.getByLabelText("Time"), { target: { value: "10:05" } });
    const direct = { name: /no changes.*55 min/ };
    fireEvent.click(await sheet.findByRole("button", direct, { timeout: 2000 }));
    fireEvent.click(sheet.getByRole("button", { name: "Take this route" }));
    const { travel } = vi.mocked(actions.updateStop).mock.calls[0]![1];
    expect(travel).toMatchObject({ route: "G", minutes: 50 });
  });

  it("follows the plan when somebody else changes the stop's time", async () => {
    const { rerender } = await show(trip(toAsakusa({ time: "11:00" })));
    await screen.findByText("Train · about 50 min");
    const sheet = await openSheet();
    expect(sheet.getByLabelText("Time")).toHaveValue("11:00");
    rerender(trip(toAsakusa({ time: "12:30" })));
    await waitFor(() => expect(sheet.getByLabelText("Time")).toHaveValue("12:30"));
    expect(sheet.queryByRole("button", { name: /Plan to be/ })).not.toBeInTheDocument();
  });

  it("keeps the tab somebody tapped, whatever is suggested later", async () => {
    let answer = () => {};
    services({ wait: new Promise<void>((go) => (answer = go)), trains: false });
    await show(trip(toAsakusa(), { destinations: [destination("dest-1", "JP", "Tokyo")] }));
    const sheet = await openSheet();
    // Nothing is known yet: what would the button save?
    expect(sheet.getByRole("button", { name: "Take public transport" })).toBeDisabled();
    fireEvent.click(sheet.getByRole("tab", { name: /Walk/ }));
    expect(sheet.getByRole("button", { name: "Walk this one" })).toBeEnabled();
    answer();
    await sheet.findByRole("tab", { name: /Car or taxi \d/ });
    expect(sheet.getByRole("tab", { name: /Walk/ })).toHaveAttribute("aria-selected", "true");
  });

  it("warns when the two times are too close, and says when to leave when they aren't", async () => {
    await show(trip(toAsakusa({ time: "10:20" })));
    expect(
      await screen.findByText("Too tight: only 20 min between the two times"),
    ).toBeInTheDocument();
    cleanup();
    await show(trip(toAsakusa({ time: "11:00" })));
    expect(await screen.findByText(/^Leave by 1\d:\d[05] · Ginza Line/)).toBeInTheDocument();
  });

  it("lets viewers look without changing anything", async () => {
    const { actions } = await show(trip(toAsakusa(), { canEdit: false, myRole: "viewer" }));
    await screen.findByText("Train · about 50 min");
    expect(screen.queryByLabelText(/If it's far/)).not.toBeInTheDocument();
    const sheet = await openSheet();
    expect(await sheet.findByRole("list", { name: "Routes" })).toBeInTheDocument();
    for (const name of [/Take/, /Go by/, /Plan to be/, /my own time/, /^Save/])
      expect(sheet.queryByRole("button", { name })).not.toBeInTheDocument();
    expect(actions.updateStop).not.toHaveBeenCalled();
  });

  it("suggests nothing where no timetable is known, and takes typed minutes", async () => {
    const saigon: Destination = destination("dest-1", "VN", "Ho Chi Minh City");
    const market = place("p1", "Ben Thanh Market", 10.7725, 106.698);
    const airport = place("p2", "Tan Son Nhat Airport", 10.8185, 106.6588);
    const { actions } = await show(
      trip(toAsakusa(), { destinations: [saigon], places: [market, airport] }),
    );
    expect(await screen.findByText(/^Too far to walk · /)).toBeInTheDocument();
    expect(
      await screen.findByText(/^Car or Grab .* public transport not known$/),
    ).toBeInTheDocument();
    expect(screen.getByText("1 to choose")).toBeInTheDocument();
    const sheet = await openSheet();
    expect(transitAsks()).toEqual([]);
    expect(sheet.getByText(/no timetable for this country/)).toBeInTheDocument();
    const minutes = sheet.getByLabelText("Minutes it takes");
    fireEvent.change(minutes, { target: { value: "0" } });
    expect(sheet.queryByRole("button", { name: /^Save/ })).not.toBeInTheDocument();
    fireEvent.change(minutes, { target: { value: "45" } });
    // Minutes typed for the train aren't the car's.
    fireEvent.click(sheet.getByRole("tab", { name: /Car or Grab/ }));
    expect(sheet.getByRole("button", { name: "Go by car or Grab" })).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("tab", { name: /Public transport/ }));
    fireEvent.click(sheet.getByRole("button", { name: "Save 45 min" }));
    expect(actions.updateStop).toHaveBeenCalledTimes(1);
    expect(actions.updateStop).toHaveBeenCalledWith("s2", {
      travel: expect.objectContaining({ mode: "transit", minutes: 45 }),
    });
  });

  it("doesn't tell people to add minutes where they can't", async () => {
    const viewer = { canEdit: false, myRole: "viewer" as const };
    await show(
      trip(toAsakusa(), { ...viewer, destinations: [destination("dest-1", "SG", "Singapore")] }),
    );
    await screen.findByText(/^Too far to walk/);
    const sheet = await openSheet();
    fireEvent.click(sheet.getByRole("tab", { name: /Public transport/ }));
    expect(sheet.getByText(/no timetable for this country/)).not.toHaveTextContent("add its");
  });

  it("opens Amap and Baidu in China", async () => {
    const beijing = destination("dest-1", "CN", "Beijing");
    const palace = place("p1", "Forbidden City", 39.9163, 116.3972);
    const summer = place("p2", "Summer Palace", 39.9999, 116.2755);
    await show(trip(toAsakusa(), { destinations: [beijing], places: [palace, summer] }));
    await screen.findByText(/^Too far to walk/);
    const sheet = await openSheet();
    expect(sheet.getByRole("link", { name: /Open in Amap/ })).toBeInTheDocument();
    expect(sheet.getByRole("link", { name: /Open in Baidu Maps/ })).toBeInTheDocument();
    expect(sheet.queryByRole("link", { name: /Google/ })).not.toBeInTheDocument();
  });

  it("sets how a day goes when it's far, and offers the city's other days once", async () => {
    const { actions } = await show(trip(toAsakusa()));
    const select = await screen.findByLabelText(/If it's far/);
    expect(screen.queryByRole("button", { name: /Do the same/ })).not.toBeInTheDocument();
    // The trip itself doesn't change here (the actions are fakes), so "Suggest" stays the value.
    fireEvent.change(select, { target: { value: "drive" } });
    expect(actions.updateDay).toHaveBeenCalledWith("d1", { ride: "drive" });
    cleanup();

    const days = [
      day("d1", 0, { ride: "transit" }),
      day("d2", 1),
      day("d3", 2, { destinationId: "x" }),
    ];
    const { actions: again } = await show(trip(toAsakusa(), { days }));
    fireEvent.change(await screen.findByLabelText(/If it's far/), { target: { value: "drive" } });
    fireEvent.click(
      await screen.findByRole("button", { name: "Do the same on the other day in Tokyo" }),
    );
    expect(again.updateDay).toHaveBeenLastCalledWith("d2", { ride: "transit" });
    expect(again.updateDay).not.toHaveBeenCalledWith("d3", expect.anything());
  });

  it("goes by the day's setting", async () => {
    const days = [day("d1", 0, { ride: "drive" })];
    await show(trip(toAsakusa(), { days }));
    expect(await screen.findByText(/^Car or taxi · \d+–\d+ min$/)).toBeInTheDocument();
    expect(transitAsks()).toEqual([]);
  });

  it("says so when nothing can be reached, and tries again when back online", async () => {
    services({ offline: true });
    await show(trip(toAsakusa()));
    expect(await screen.findByText("Times aren't available right now")).toBeInTheDocument();
    const sheet = await openSheet();
    expect(await sheet.findByText(/can't be reached right now/)).toBeInTheDocument();
    services();
    act(() => void window.dispatchEvent(new Event("online")));
    expect(await sheet.findByRole("tab", { name: /Public transport 50 min/ })).toBeInTheDocument();
  });

  it("shares what the sheet finds out with the plan behind it", async () => {
    services({ trouble: true });
    await show(trip(toAsakusa()));
    expect(await screen.findByText(/public transport not known$/)).toBeInTheDocument();
    services();
    const sheet = await openSheet();
    fireEvent.click(await sheet.findByRole("button", { name: "Try again" }));
    await sheet.findByRole("tab", { name: /Public transport 50 min Suggested/ });
    fireEvent.click(sheet.getByRole("button", { name: "Close" }));
    expect(await screen.findByText("Train · about 50 min")).toBeInTheDocument();
  });

  it("looks nothing up for a day that's over, and says so", async () => {
    const days = [day("d1", 0, { date: "2026-12-20" })];
    await show(trip(toAsakusa(), { days }));
    expect(await screen.findByText(/ apart$/)).toBeInTheDocument();
    expect(screen.queryByText(/to choose/)).not.toBeInTheDocument();
    const sheet = await openSheet();
    expect(await sheet.findByText(/This day is over/)).toBeInTheDocument();
    expect(sheet.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(transitAsks()).toEqual([]);
  });

  it("asks with the city's real time zone, once, when the forecast names it", async () => {
    const sydney = { ...destination("dest-1", "AU", "Sydney"), lat: -33.87, lng: 151.21 };
    const places = [
      place("p1", "Opera House", -33.8568, 151.2153),
      place("p2", "Bondi Beach", -33.8915, 151.2767),
    ];
    services({ zone: "Australia/Sydney" });
    await show(trip(toAsakusa({ time: "14:00" }), { destinations: [sydney], places }));
    await waitFor(() => expect(transitAsks().length).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 100));
    // Two in the afternoon there, in summer time.
    expect(transitAsks()[0]!.searchParams.get("time")).toBe("2026-12-29T03:00:00Z");
    expect(transitAsks()[0]!.searchParams.get("arriveBy")).toBe("true");
  });

  it("doesn't promise a chosen route that isn't in the timetable at that time", async () => {
    const travel = { ...journey, route: "KK", lines: "Keikyu Airport Line", minutes: 46 };
    const { actions } = await show(trip(toAsakusa({ travel, time: "10:55" })));
    expect(
      await screen.findByText(
        "Keikyu Airport Line · not among the ways found for 10:55, tap to compare",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Leave by/)).not.toBeInTheDocument();
    const sheet = await openSheet();
    expect(
      await sheet.findByText(/^Keikyu Airport Line isn't among the ways found for 10:55/),
    ).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("button", { name: "Take this route" }));
    expect(vi.mocked(actions.updateStop).mock.calls[0]![1].travel).toMatchObject({ route: "G" });
    cleanup();

    // The timetable knows the area, but nothing runs then.
    services({ trains: false });
    __resetTransitForTests();
    localStorage.clear();
    await show(trip(toAsakusa({ travel, time: "10:56" })));
    const again = await openSheet();
    await again.findByText(/found no timetable for this way/);
    expect(again.queryByText(/Leave by/)).not.toBeInTheDocument();
  });

  it("knows the chosen route again under another name", async () => {
    const travel = { ...journey, route: "X", lines: "Tokyo Metro Ginza Line", minutes: 46 };
    await show(trip(toAsakusa({ travel, time: "10:55" })));
    expect(await screen.findByText("Train · about 50 min")).toBeInTheDocument();
    const sheet = await openSheet();
    expect(await sheet.findByRole("button", { name: "In the plan" })).toBeInTheDocument();
    expect(sheet.queryByText(/among the ways found/)).not.toBeInTheDocument();
  });

  it("doesn't suggest public transport when nothing runs, whatever the day's setting", async () => {
    // The recorded trains go around ten in the morning.
    const days = [day("d1", 0, { date: "2026-12-29", ride: "transit" })];
    await show(trip(toAsakusa({ time: "23:30" }), { days }));
    expect(
      await screen.findByText("Nothing seems to run around 23:30. Tap to check"),
    ).toBeInTheDocument();
    const sheet = await openSheet();
    expect(await sheet.findByText(/^Nothing seems to run around 23:30/)).toBeInTheDocument();
    expect(sheet.queryByText("Suggested")).not.toBeInTheDocument();
  });

  it("holds still while somebody types, whatever comes in", async () => {
    let answer = () => {};
    services({ wait: new Promise<void>((go) => (answer = go)), trains: false });
    const { actions } = await show(trip(toAsakusa()));
    const sheet = await openSheet();
    fireEvent.click(sheet.getByRole("button", { name: "Use my own time" }));
    fireEvent.change(sheet.getByLabelText("Minutes it takes"), { target: { value: "55" } });
    expect(sheet.getByRole("button", { name: "Save 55 min" })).toBeEnabled();
    answer();
    await sheet.findByRole("tab", { name: /Car or taxi \d/ });
    expect(sheet.getByLabelText("Minutes it takes")).toHaveValue("55");
    fireEvent.click(sheet.getByRole("button", { name: "Save 55 min" }));
    expect(actions.updateStop).toHaveBeenCalledWith("s2", {
      travel: { ...journey, minutes: 55 },
    });
  });

  it("stays on the route somebody tapped when another time would suggest a car", async () => {
    await show(trip(toAsakusa()));
    await screen.findByText("Train · about 50 min");
    const sheet = await openSheet();
    fireEvent.click(await sheet.findByRole("button", { name: /1 change.*45 min/ }));
    services({ slower: 60 });
    fireEvent.change(sheet.getByLabelText("Time"), { target: { value: "10:05" } });
    await sheet.findByRole("tab", { name: /Car or taxi .* Suggested/ }, { timeout: 2000 });
    expect(sheet.getByRole("tab", { name: /Public transport/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("takes typed minutes out again when the field is emptied, and says what isn't minutes", async () => {
    const travel = { ...journey, mode: "drive" as const, minutes: 70 };
    const { actions } = await show(trip(toAsakusa({ travel })));
    expect(await screen.findByText("Car or taxi · 1 h 10 min")).toBeInTheDocument();
    const sheet = await openSheet();
    await sheet.findByText("Time typed by a traveller, for 10.0 km.");
    const minutes = sheet.getByLabelText("Minutes it takes");
    fireEvent.change(minutes, { target: { value: "1h30" } });
    expect(sheet.getByRole("alert")).toHaveTextContent("from 1 to 1440");
    expect(sheet.getByRole("button", { name: "In the plan" })).toBeDisabled();
    fireEvent.submit(minutes);
    expect(actions.updateStop).not.toHaveBeenCalled();
    fireEvent.change(minutes, { target: { value: "" } });
    expect(sheet.queryByRole("alert")).not.toBeInTheDocument();
    expect(sheet.getByRole("tab", { name: /Car or taxi \d+–\d+ min/ })).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("button", { name: "Remove the 1 h 10 min" }));
    expect(actions.updateStop).toHaveBeenCalledWith("s2", {
      travel: { mode: "drive", from: journey.from, to: journey.to },
    });
  });

  it("says it's still working, until it really can't", async () => {
    let answer = () => {};
    services({ wait: new Promise<void>((go) => (answer = go)) });
    await show(trip(toAsakusa()));
    const sheet = await openSheet();
    fireEvent.click(sheet.getByRole("tab", { name: /Walk/ }));
    expect(sheet.getByRole("status")).toHaveTextContent("Working out the walk…");
    expect(sheet.queryByText(/can't be worked out/)).not.toBeInTheDocument();
    answer();
    expect(await sheet.findByText(/^12.0 km on foot/)).toBeInTheDocument();
  });

  it("shows that it's trying again", async () => {
    services({ trouble: true });
    await show(trip(toAsakusa()));
    const sheet = await openSheet();
    const retry = await sheet.findByRole("button", { name: "Try again" });
    let answer = () => {};
    services({ wait: new Promise<void>((go) => (answer = go)) });
    fireEvent.click(retry);
    expect(await sheet.findByText(/Looking up trains and buses/)).toBeInTheDocument();
    answer();
    expect(await sheet.findByRole("tab", { name: /Public transport 50 min/ })).toBeInTheDocument();
  });

  it("asks again for the day's own times after an outage, showing older ones meanwhile", async () => {
    // Saved weeks ago, when the day was too far off to have its own timetable.
    const ask = { from: journey.from, to: journey.to, time: "10:00", arrive: false };
    const typical = await getTimetable({ ...ask, date: "2027-01-12", zone: "Asia/Tokyo" });
    expect(typical).toMatchObject({ exact: false });
    __resetTransitForTests();
    services({ trouble: true });
    await show(trip(toAsakusa()));
    expect(await screen.findByText("Train · about 50 min")).toBeInTheDocument();
    const sheet = await openSheet();
    expect(await sheet.findByText(/so this is an older answer/)).toBeInTheDocument();
    services();
    act(() => void window.dispatchEvent(new Event("online")));
    expect(await sheet.findByText(/Timetable for Tue 29 Dec/)).toBeInTheDocument();
    expect(sheet.queryByText(/older answer/)).not.toBeInTheDocument();
  });

  it("looks up a time after midnight on the next day", async () => {
    const stops = toAsakusa().map((s) => (s.id === "s1" ? { ...s, time: "22:30" } : s));
    await show(trip(stops));
    const sheet = await openSheet();
    fireEvent.change(sheet.getByLabelText("Time"), { target: { value: "00:30" } });
    await waitFor(
      () =>
        expect(transitAsks().at(-1)!.searchParams.get("time")).toBe(
          // Half past midnight on the 30th in Tokyo.
          "2026-12-29T15:30:00Z",
        ),
      { timeout: 2000 },
    );
  });

  it("gives no clock times over a border where the clocks differ", async () => {
    const destinations = [
      destination("dest-1", "TH", "Hat Yai"),
      destination("my", "MY", "Alor Setar"),
    ];
    const places = [
      place("p1", "Hat Yai", 7.0, 100.47),
      place("p2", "Alor Setar", 6.12, 100.37, { destinationId: "my" }),
    ];
    await show(trip(toAsakusa({ time: "09:55" }), { destinations, places }));
    const sheet = await openSheet();
    fireEvent.click(sheet.getByRole("tab", { name: /Public transport/ }));
    await sheet.findByRole("list", { name: "Routes" });
    expect(sheet.getByText(/^The clocks differ between these two places/)).toBeInTheDocument();
    expect(sheet.queryByText(/Leave by|There about/)).not.toBeInTheDocument();
    expect(sheet.queryByText(/\d\d:\d\d–\d\d:\d\d/)).not.toBeInTheDocument();
    // Leaving at ten is by the clocks in Thailand.
    fireEvent.change(sheet.getByLabelText(/Leave at a time/), { target: { value: "leave" } });
    fireEvent.change(sheet.getByLabelText("Time"), { target: { value: "10:00" } });
    await waitFor(
      () => expect(transitAsks().at(-1)!.searchParams.get("time")).toBe("2026-12-29T03:00:00Z"),
      { timeout: 2000 },
    );
    expect(sheet.queryByRole("button", { name: /Plan to be/ })).not.toBeInTheDocument();
  });

  it("returns to the hop it was opened from", async () => {
    await show(trip(toAsakusa()));
    const opener = await row();
    opener.focus();
    fireEvent.click(opener);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.contains(document.activeElement)).toBe(true);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(async () => expect(await row()).toHaveFocus());
  });

  it("stops asking for the last person once they sign out", async () => {
    let answer = () => {};
    services({ wait: new Promise<void>((go) => (answer = go)) });
    const hop = {
      from: { coords: journey.from, label: "Shibuya" },
      to: { coords: journey.to, label: "Asakusa" },
      when: { time: "10:00", arrive: false },
      date: "2026-12-29",
      zone: "Asia/Tokyo",
      timetabled: true,
    } as Hop;
    const loading = loadHop(hop, {}, { limitKm: 1.2, ride: null }, () => {});
    await waitFor(() => expect(asked).toHaveLength(1));
    clearTripCopies();
    answer();
    await loading;
    expect(transitAsks()).toEqual([]);
    expect(localStorage.getItem("wayfare:transit")).toBeNull();
  });

  it("offers a road trip's other towns the same car", async () => {
    const destinations = [
      destination("dest-1", "NZ", "Queenstown"),
      destination("anau", "NZ", "Te Anau"),
      destination("sydney", "AU", "Sydney"),
    ];
    const days = [
      day("d1", 0, { ride: "drive" }),
      day("d2", 1),
      day("d3", 2, { destinationId: "anau" }),
      day("d4", 3, { destinationId: "sydney" }),
      // Over: what they did there stays as it was.
      day("d0", 4, { destinationId: "anau", date: "2026-12-20" }),
    ];
    const { actions } = await show(trip(toAsakusa(), { days, destinations }));
    fireEvent.change(await screen.findByLabelText(/If it's far/), { target: { value: "" } });
    expect(
      screen.getByRole("button", { name: "Do the same on the other day in Queenstown" }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Do the same on the other 2 days in New Zealand" }),
    );
    const changed = vi.mocked(actions.updateDay).mock.calls.slice(1);
    expect(changed).toEqual([
      ["d2", { ride: "drive" }],
      ["d3", { ride: "drive" }],
    ]);
  });

  it("draws the picked route on a map when asked", async () => {
    await show(trip(toAsakusa()));
    await screen.findByText("Train · about 50 min");
    const sheet = await openSheet();
    fireEvent.click(await sheet.findByRole("button", { name: "See it on the map" }));
    expect(sheet.getByRole("img", { name: "The way to Asakusa" })).toBeInTheDocument();
  });
});
