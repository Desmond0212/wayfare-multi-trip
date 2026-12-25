import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Destination, Stop } from "@/lib/model";
import { __resetRoutingForTests } from "@/lib/routing";
import { __resetTransitForTests } from "@/lib/transit";
import type { TripSnapshot } from "@/lib/trip-store";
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

let asked: URL[] = [];
const transitAsks = () => asked.filter((url) => url.hostname === "api.transitous.org");

/** The outside services: walks at 4.5 km/h, drives as given, and Tokyo's recorded timetable. */
function services({ offline = false, trains = true } = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input, "https://wayfare.test");
      asked.push(url);
      if (offline) throw new TypeError("offline");
      if (url.hostname === "api.transitous.org")
        return Response.json({ itineraries: trains ? answers.tokyo : [] });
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

async function show(snap: TripSnapshot) {
  const { element, value } = renderInTrip(() => <Plan />, snap, {
    path: "/trips/$tripId/plan",
    initial: "/trips/trip-1/plan",
  });
  render(element);
  await screen.findByRole("heading", { name: "Plan" });
  // In an object: the fake actions answer to any name, so a promise would take them for one.
  return { actions: value.actions };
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
  });

  it("shows a choice on the plan and lets it go back to the suggestion", async () => {
    const travel = {
      mode: "drive" as const,
      from: { lat: 35.659, lng: 139.7016 },
      to: { lat: 35.7126, lng: 139.7966 },
    };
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
    expect(actions.updateStop).toHaveBeenCalledWith("s2", {
      time: expect.stringMatching(/^1[01]:\d[05]$/),
    });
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
    for (const name of [/Take/, /Go by/, /Plan to be/, /my own time/, /^Save$/])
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
    expect(await screen.findByText(/^Car or Grab .* train time not known$/)).toBeInTheDocument();
    expect(screen.getByText("1 to choose")).toBeInTheDocument();
    const sheet = await openSheet();
    expect(transitAsks()).toEqual([]);
    expect(sheet.getByText(/no timetable for this country/)).toBeInTheDocument();
    const save = sheet.getByRole("button", { name: "Save" });
    fireEvent.change(sheet.getByLabelText("Minutes it takes"), { target: { value: "0" } });
    expect(save).toBeDisabled();
    fireEvent.change(sheet.getByLabelText("Minutes it takes"), { target: { value: "45" } });
    fireEvent.click(save);
    expect(actions.updateStop).toHaveBeenCalledWith("s2", {
      travel: expect.objectContaining({ mode: "transit", minutes: 45 }),
    });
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

  it("draws the picked route on a map when asked", async () => {
    await show(trip(toAsakusa()));
    await screen.findByText("Train · about 50 min");
    const sheet = await openSheet();
    fireEvent.click(await sheet.findByRole("button", { name: "See it on the map" }));
    expect(sheet.getByRole("img", { name: "The way to Asakusa" })).toBeInTheDocument();
  });
});
