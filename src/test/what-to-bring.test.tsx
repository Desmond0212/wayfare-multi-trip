import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WhatToBring } from "@/components/checklist/WhatToBring";
import { TripProvider, useTrip } from "@/components/trip/TripContext";
import { readBring } from "@/lib/bring-memory";
import { packingForTrip } from "@/lib/packing";
import { Route as ChecklistRoute } from "@/routes/trips.$tripId.checklist";
import { day, destination, renderInTrip, snapshot } from "@/test/plan-fixtures";
import { HANOI, TOKYO, at, averages, forecast, twelve } from "@/test/weather-fixtures";

const Checklist = ChecklistRoute.options.component!;

let online = true;
beforeEach(() => {
  online = true;
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (!online) throw new TypeError("offline");
      return Response.json(
        url.startsWith("/climate/") ? averages : forecast(new Date().toISOString().slice(0, 10)),
      );
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const listItem = (label: string, ownerUserId: string | null) =>
  ({ id: label, label, ownerUserId, done: false, position: 1, category: null }) as never;
const REGION = { name: "What to bring" };
const clock = (today: string) =>
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${today}T03:00:00Z`) });

/**
 * The card on `today`, in a trip that takes additions and deletions as the real one does. Opened,
 * unless `folded`. With `page`, it's the whole checklist screen.
 */
async function show(
  today: string,
  extra: Parameters<typeof snapshot>[0] = {},
  {
    dates: [startDate, endDate] = ["2027-03-12", "2027-03-19"],
    folded = false,
    page = false,
  }: { dates?: [string, string]; folded?: boolean; page?: boolean } = {},
) {
  clock(today);
  const onAdded = vi.fn();
  const added = vi.fn();
  let change: (next: Parameters<typeof snapshot>[0]) => void = () => {};
  function Live() {
    const outer = useTrip();
    const [more, setMore] = useState<Parameters<typeof snapshot>[0]>({});
    const [checklist, setChecklist] = useState(outer.trip.checklist);
    change = (next) => {
      if (next?.checklist) setChecklist(next.checklist);
      setMore(next);
    };
    const addChecklistItem: typeof outer.actions.addChecklistItem = (label, options) => {
      added(label, options);
      setChecklist((was) => [...was, listItem(label, "me")]);
      return crypto.randomUUID();
    };
    return (
      <TripProvider
        value={{
          ...outer,
          me: { ...outer.me, user: { ...outer.me.user, id: "user-1" } },
          trip: { ...outer.trip, ...more, checklist },
          actions: { ...outer.actions, addChecklistItem },
        }}
      >
        {page ? <Checklist /> : <WhatToBring today={today} onAdded={onAdded} />}
        <p>The lists</p>
      </TripProvider>
    );
  }
  const base = snapshot({ destinations: [TOKYO], ...extra });
  const trip = { ...base, trip: { ...base.trip!, startDate, endDate } };
  const { element, router } = renderInTrip(() => <Live />, trip, {
    path: "/trips/$tripId/checklist",
    initial: "/trips/trip-1/checklist",
  });
  render(element);
  if (!folded) fireEvent.click(await header());
  return { onAdded, added, router, change: (next: typeof extra) => act(() => change(next)) };
}
const card = () => screen.findByRole("region", REGION);
const header = () => screen.findByRole("button", { name: /^What to bring/ });
const add = () => screen.findByRole("button", { name: "Add to my list" });
const labels = async () =>
  within(await card())
    .getAllByRole("listitem")
    .map((row) => row.firstChild!.textContent);

describe("What to bring", () => {
  it("suggests what suits the weather, says why, and names whose figures they are", async () => {
    await show("2026-12-25");
    const rows = within(await card()).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([
      "Warm coat, sweater and scarfIt drops to 5°",
      "Small umbrellaRain on about 3 days in 10",
    ]);
    expect(screen.getByRole("link", { name: /Open-Meteo.com/ })).toBeVisible();
  });

  it("adds what's missing to the person's own list, shows that list, and says it's done", async () => {
    const { added, onAdded } = await show("2026-12-25", {
      checklist: [listItem("warm coat, sweater and scarf ", null)],
    });
    expect(await header()).toHaveTextContent("1 thing for the weather on your dates");
    fireEvent.click(await add());
    expect(added.mock.calls).toEqual([
      ["Small umbrella", { personal: true, category: "Clothing" }],
    ]);
    expect(onAdded).toHaveBeenCalledTimes(1);
    const done = await screen.findByText(/^Nothing else to add/);
    expect(done).toHaveFocus();
    expect(within(await card()).queryByRole("button")).toBeNull();
  });

  it("takes a deleted suggestion as a no, also the next time", async () => {
    const first = await show("2026-12-25");
    fireEvent.click(await add());
    await screen.findByText(/^Nothing else to add/);
    first.change({ checklist: [] });
    expect(await card()).toHaveTextContent("Nothing else to add");
    cleanup();
    await show("2026-12-25", {}, { folded: true });
    expect(await screen.findByText(/^Nothing else to add/)).not.toHaveFocus();
    // Only in this trip.
    expect(readBring("trip-2").taken).toEqual([]);
  });

  it("stays folded when the weather comes later, so the lists don't move", async () => {
    await show("2026-12-25", {}, { folded: true });
    expect(await header()).toHaveAttribute("aria-expanded", "false");
    expect(await header()).toHaveTextContent("2 things for the weather on your dates");
    expect(screen.queryByRole("listitem")).toBeNull();
    cleanup();
    // The device has the weather by now.
    await show("2026-12-25", {}, { folded: true });
    expect(await header()).toHaveAttribute("aria-expanded", "true");
    expect(await labels()).toHaveLength(2);
    fireEvent.click(await header());
    expect(screen.queryByRole("listitem")).toBeNull();
    cleanup();
    await show("2026-12-25", {}, { folded: true });
    expect(await header()).toHaveAttribute("aria-expanded", "false");
  });

  it("goes along when a place is added", async () => {
    const { change } = await show("2027-03-11");
    expect(await labels()).not.toContain("Sunscreen, hat and sunglasses");
    const danang = at("dest-3", "VN", "Hanoi", 21.03, 105.85, 1);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith("/climate/")) return Response.json(averages);
        const hot = forecast("2027-03-11", "Asia/Bangkok");
        hot.daily.uv_index_max.fill(9);
        return Response.json(hot);
      }),
    );
    change({
      destinations: [TOKYO, danang],
      days: [
        day("d1", 1, { date: "2027-03-12", destinationId: TOKYO.id }),
        day("d2", 2, { date: "2027-03-16", destinationId: danang.id }),
      ],
    });
    await vi.waitFor(async () =>
      expect(await card()).toHaveTextContent(
        "Sunscreen, hat and sunglassesUV index up to 9 (Hanoi)",
      ),
    );
  });

  it("asks again when the app is back online", async () => {
    await show("2027-03-11");
    const asked = () =>
      vi.mocked(fetch).mock.calls.filter(([url]) => String(url).includes("open-meteo")).length;
    expect(asked()).toBe(1);
    vi.setSystemTime(new Date("2027-03-11T09:00:00Z"));
    act(() => void window.dispatchEvent(new Event("online")));
    await vi.waitFor(() => expect(asked()).toBe(2));
  });

  it("says how old the forecast is when there's no newer one", async () => {
    const both = {
      destinations: [TOKYO, HANOI],
      days: [
        day("d1", 1, { date: "2027-03-12", destinationId: TOKYO.id }),
        day("d2", 2, { date: "2027-03-16", destinationId: HANOI.id }),
      ],
    };
    await show("2027-03-11", both);
    expect(await card()).not.toHaveTextContent("From a forecast");
    cleanup();
    // One place was looked up later. The oldest counts.
    const [key, saved] = Object.entries(localStorage).find(([, v]) => /"fetchedAt"/.test(v))!;
    const newer = JSON.parse(saved);
    newer.fetchedAt += 5 * 3_600_000;
    localStorage.setItem(key, JSON.stringify(newer));
    // Not while a newer one may still come.
    let refuse = () => {};
    const slow = new Promise<never>((_, fail) => (refuse = () => fail(new TypeError("offline"))));
    vi.stubGlobal(
      "fetch",
      vi.fn(() => slow),
    );
    await show("2027-03-12", both, { folded: true });
    expect(await labels()).toContain("Warm coat, sweater and scarf");
    expect(await card()).not.toHaveTextContent("From a forecast");
    refuse();
    await vi.waitFor(async () =>
      expect(await card()).toHaveTextContent("From a forecast saved 24 hours ago."),
    );
  });

  it.each([
    ["their own list", "user-1", false],
    ["their own list, not sent yet", "me", false],
    ["the shared list", null, false],
    ["another person's private list", "someone-else", true],
  ])("looks at %s before suggesting something", async (_, owner, suggested) => {
    await show("2026-12-25", { checklist: [listItem("Small umbrella", owner)] });
    expect(within(await card()).queryAllByText("Small umbrella")).toHaveLength(suggested ? 1 : 0);
  });

  it("makes one list for all places, and says which place asks for what", async () => {
    await show("2026-12-25", {
      destinations: [TOKYO, HANOI],
      days: [
        day("d1", 1, { date: "2027-03-12", destinationId: TOKYO.id }),
        day("d2", 2, { date: "2027-03-16", destinationId: HANOI.id }),
      ],
    });
    const region = await card();
    expect(within(region).getAllByText("Small umbrella")).toHaveLength(1);
    expect(region).toHaveTextContent("Rain on about 3 days in 10 (Tokyo, Hanoi)");
  });

  it.each([
    ["the rainy season", "2027-06-20", "2027-06-27", "Your dates are in the rainy season"],
    ["a storm season", "2027-08-20", "2027-08-27", "Your dates are in typhoon season"],
  ])("goes by %s too", async (_, from, to, why) => {
    await show("2027-01-05", {}, { dates: [from, to] });
    expect(await card()).toHaveTextContent(why);
  });

  it("waits for everything instead of moving the lists twice", async () => {
    let answer = () => {};
    const usual = new Promise<void>((done) => (answer = done));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (!url.startsWith("/climate/")) return Response.json(forecast("2027-03-11"));
        await usual;
        return Response.json(averages);
      }),
    );
    await show("2027-03-11", {}, { folded: true });
    // The forecast alone could suggest something already.
    await vi.waitFor(() => expect(localStorage.length).toBeGreaterThan(0));
    expect(await card()).toHaveTextContent("Checking the weather on your dates…");
    expect(screen.queryByRole("listitem")).toBeNull();
    answer();
    expect(await header()).toHaveTextContent("thing");
    expect(await card()).not.toHaveTextContent("Checking");
  });

  it.each([
    ["a trip that's over", "2027-04-01", {}],
    ["a place without a city", "2026-12-25", { destinations: [destination("d", "JP", null)] }],
    ["no destination", "2026-12-25", { destinations: [] }],
  ])("isn't there for %s", async (_, today, extra) => {
    await show(today, extra, { folded: true });
    expect(await screen.findByText("The lists")).toBeInTheDocument();
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(screen.queryByRole("region", { name: "What to bring" })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("says so when the weather can't be reached, and waits for all of it the next time", async () => {
    online = false;
    await show("2026-12-25", {}, { folded: true });
    expect(await screen.findByText(/^The weather couldn't be loaded/)).toBeInTheDocument();
    const seen: string[] = [];
    const watch = new MutationObserver(() =>
      seen.push(screen.getByRole("region", REGION).textContent!.trim()),
    );
    watch.observe(await card(), { childList: true, characterData: true, subtree: true });
    online = true;
    act(() => void window.dispatchEvent(new Event("online")));
    expect(await header()).toHaveTextContent("2 things");
    watch.disconnect();
    expect(new Set(seen)).toEqual(
      new Set([
        "What to bringChecking the weather on your dates…",
        "What to bring2 things for the weather on your dates",
      ]),
    );
  });

  it("has nothing to add for mild and dry weather", async () => {
    const mild = structuredClone(averages);
    for (const city of mild.cities)
      Object.assign(city, {
        high: twelve(24),
        low: twelve(21),
        rain: twelve(5),
        rainDays: twelve(1),
      });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.startsWith("/climate/") ? Response.json(mild) : Response.json({}, { status: 500 }),
      ),
    );
    await show("2026-12-25", {}, { folded: true });
    expect(await screen.findByText(/^Nothing else to add/)).toBeInTheDocument();
  });
});

describe("the checklist screen", () => {
  it("has it above the lists, and opens your own list when you add", async () => {
    const { router } = await show("2026-12-25", {}, { page: true });
    const tabs = screen.getByRole("tablist");
    expect((await card()).compareDocumentPosition(tabs)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const [shared, mine] = within(tabs).getAllByRole("tab");
    expect(shared).toHaveAttribute("aria-selected", "true");
    const go = vi.spyOn(router, "navigate");
    fireEvent.click(await add());
    await vi.waitFor(() => expect(mine).toHaveAttribute("aria-selected", "true"));
    expect(go.mock.lastCall![0]).toMatchObject({ resetScroll: true });
    // A tap on a tab keeps the page where it is.
    fireEvent.click(shared!);
    await vi.waitFor(() => expect(shared).toHaveAttribute("aria-selected", "true"));
    expect(go.mock.lastCall![0]).toMatchObject({ resetScroll: false });
  });
});

describe("one list for the whole trip", () => {
  const item = (label: string, why: string, category = "Clothing" as const) => ({
    label,
    why,
    category,
  });

  it("puts the same thing on it once, with every reason", () => {
    expect(
      packingForTrip([
        { name: "Hanoi", items: [item("Coat", "Cold"), item("Hat", "Sun")] },
        { name: "Tokyo", items: [item("Coat", "Snow"), item("Hat", "Sun")] },
        { name: "Hanoi", items: [item("Coat", "Cold")] },
      ]),
    ).toEqual([
      {
        label: "Coat",
        category: "Clothing",
        reasons: [
          { why: "Cold", places: ["Hanoi"] },
          { why: "Snow", places: ["Tokyo"] },
        ],
      },
      { label: "Hat", category: "Clothing", reasons: [{ why: "Sun", places: ["Hanoi", "Tokyo"] }] },
    ]);
  });

  it("asks for one umbrella, and keeps the kinds of things together", () => {
    const list = packingForTrip([
      {
        name: "Hanoi",
        items: [
          item("Umbrella and a light raincoat", "Rain"),
          { label: "Sunscreen", why: "Sun", category: "Health" },
        ],
      },
      { name: "Tokyo", items: [item("Small umbrella", "Rain"), item("Coat", "Cold")] },
    ]);
    expect(list.map((i) => i.label)).toEqual([
      "Umbrella and a light raincoat",
      "Coat",
      "Sunscreen",
    ]);
  });

  it("asks for the coats a trip needs, not for four", () => {
    const pack = (...asked: string[]) =>
      packingForTrip(
        asked.map((label, i) => ({ name: `City ${i}`, items: [item(label, "Cold")] })),
      ).map((i) => i.label);
    const [thin, jacket, warm, winter] = [
      "Thin sweater or light jacket",
      "Jacket and a sweater",
      "Warm coat, sweater and scarf",
      "Winter coat, thermal layers, hat and gloves",
    ] as const;
    expect(pack(warm, thin, winter, jacket)).toEqual([winter, jacket]);
    expect(pack(jacket, warm)).toEqual([warm]);
    expect(pack(warm, winter)).toEqual([winter]);
    expect(pack(thin, warm)).toEqual([warm]);
    expect(pack(jacket, thin)).toEqual([jacket]);
    // A winter coat has no sweater for mild evenings elsewhere.
    expect(pack(thin, winter)).toEqual([thin, winter]);
    expect(pack(warm)).toEqual([warm]);
    expect(pack("Shoes with good grip", "Waterproof shoes with good grip")).toEqual([
      "Waterproof shoes with good grip",
    ]);
  });
});
