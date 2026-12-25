import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cardFile,
  cardFileName,
  cardTiming,
  tripArrivals,
  useCardActions,
} from "@/lib/arrival-cards";
import {
  forgetCardsOutside,
  forgetOtherCardFiles,
  forgetTripCards,
  savedCardFile,
} from "@/lib/card-files";
import type { ArrivalCard } from "@/lib/model";
import { clearTripCopies } from "@/lib/trip-store";

const card = (overrides: Partial<ArrivalCard> = {}): ArrivalCard => ({
  id: "c1",
  userId: "u1",
  countryCode: "TH",
  traveller: "Nur Aisyah",
  reference: "TH123",
  arrivalDate: "2027-05-01",
  mime: "image/png",
  size: 3,
  shared: false,
  createdAt: 0,
  ...overrides,
});

describe("tripArrivals", () => {
  const destinations = [
    { id: "bkk", countryCode: "TH", position: 1 },
    { id: "cnx", countryCode: "TH", position: 2 },
    { id: "sgn", countryCode: "VN", position: 3 },
  ];
  const day = (date: string | null, destinationId: string | null) => ({ date, destinationId });

  it("counts each time a country is entered, not each city or day", () => {
    const days = [
      day("2027-05-06", "bkk"),
      day("2027-05-01", "bkk"),
      day("2027-05-02", "cnx"),
      day("2027-05-03", null),
      day("2027-05-04", "sgn"),
      day("2027-05-05", "sgn"),
      day(null, "sgn"),
    ];
    const trip = { startDate: "2027-05-01", endDate: "2027-05-08" };
    expect(tripArrivals(trip, destinations, days)).toEqual([
      {
        countryCode: "TH",
        stays: [
          { arrive: "2027-05-01", leave: "2027-05-04" },
          { arrive: "2027-05-06", leave: "2027-05-08" },
        ],
      },
      { countryCode: "VN", stays: [{ arrive: "2027-05-04", leave: "2027-05-06" }] },
    ]);
  });

  it("falls back to the trip's first day only for its first country", () => {
    const trip = { startDate: "2027-05-01", endDate: "2027-05-08" };
    // Thailand's last day isn't known while Vietnam has no days.
    expect(tripArrivals(trip, destinations, [])).toEqual([
      { countryCode: "TH", stays: [{ arrive: "2027-05-01", leave: null }] },
      { countryCode: "VN", stays: [] },
    ]);
    expect(tripArrivals(null, destinations, [])[0]!.stays).toEqual([]);
  });
});

describe("cardTiming", () => {
  it("says when the form opens, and moves on to the next arrival", () => {
    const dates = [
      { arrive: "2027-05-01", leave: null },
      { arrive: "2027-05-20", leave: null },
    ];
    expect(cardTiming(dates, 3, "2027-04-27")).toEqual({
      state: "early",
      arrival: "2027-05-01",
      opens: "2027-04-28",
    });
    expect(cardTiming(dates, 3, "2027-04-28").state).toBe("open");
    expect(cardTiming(dates, 3, "2027-05-01").state).toBe("open");
    expect(cardTiming(dates, 3, "2027-05-02")).toMatchObject({
      state: "early",
      arrival: "2027-05-20",
    });
    expect(cardTiming(dates, 3, "2027-05-21")).toEqual({ state: "past", arrival: "2027-05-20" });
    expect(cardTiming(dates, null, "2027-01-01")).toMatchObject({ state: "open", opens: null });
    expect(cardTiming([], 3, "2027-01-01")).toEqual({ state: "no-date" });
  });
});

describe("offline copies", () => {
  let store: Map<string, Response>;
  beforeEach(() => {
    store = new Map();
    const full = (key: string | Request) =>
      new URL(typeof key === "string" ? key : key.url, "https://wayfare.test").href;
    vi.stubGlobal("caches", {
      has: async () => store.size > 0,
      open: async () => ({
        match: async (key: string) => store.get(full(key))?.clone(),
        put: async (key: string, value: Response) => void store.set(full(key), value),
        keys: async () => [...store.keys()].map((url) => new Request(url)),
        delete: async (key: Request) => store.delete(full(key)),
      }),
      delete: async () => {
        store.clear();
        return true;
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("opens a card without a connection once it has been seen", async () => {
    const fetchMock = vi.fn(
      async () => new Response("png", { headers: { "content-type": "image/png" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await cardFile("t1", card());
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await (await cardFile("t1", card())).text()).toBe("png");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("forgets removed cards, a left trip and everything on sign-out", async () => {
    vi.stubGlobal(
      "fetch",
      async () => new Response("png", { headers: { "content-type": "image/png" } }),
    );
    for (const [trip, id] of [
      ["t1", "a"],
      ["t1", "b"],
      ["t2", "c"],
    ] as const)
      await cardFile(trip, card({ id }));
    await forgetOtherCardFiles("t1", ["a"]);
    expect(await savedCardFile("t1", "a")).not.toBeNull();
    expect(await savedCardFile("t1", "b")).toBeNull();
    expect(await savedCardFile("t2", "c")).not.toBeNull();

    localStorage.setItem("wayfare:arrival-cards:t1", "[]");
    forgetTripCards("t1");
    await vi.waitFor(async () => expect(await savedCardFile("t1", "a")).toBeNull());
    expect(localStorage.getItem("wayfare:arrival-cards:t1")).toBeNull();
    expect(await savedCardFile("t2", "c")).not.toBeNull();

    clearTripCopies();
    await vi.waitFor(async () => expect(await savedCardFile("t2", "c")).toBeNull());
  });

  it("don't come back when a download finishes after signing out", async () => {
    let finish: ((response: Response) => void) | undefined;
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => (finish = resolve)));
    const download = cardFile("t1", card({ id: "late" }));
    await vi.waitFor(() => expect(finish).toBeDefined());
    clearTripCopies();
    finish!(new Response("png", { headers: { "content-type": "image/png" } }));
    await download;
    expect(await savedCardFile("t1", "late")).toBeNull();
  });

  it("go when the person is no longer on the trip, without opening it again", async () => {
    vi.stubGlobal(
      "fetch",
      async () => new Response("png", { headers: { "content-type": "image/png" } }),
    );
    await cardFile("left", card({ id: "a" }));
    await cardFile("still-on", card({ id: "b" }));
    localStorage.setItem("wayfare:arrival-cards:left", "[]");
    localStorage.setItem("wayfare:arrival-cards:list-only", "[]");
    await forgetCardsOutside(["still-on"]);
    await vi.waitFor(async () => expect(await savedCardFile("left", "a")).toBeNull());
    expect(await savedCardFile("still-on", "b")).not.toBeNull();
    expect(localStorage.getItem("wayfare:arrival-cards:left")).toBeNull();
    expect(localStorage.getItem("wayfare:arrival-cards:list-only")).toBeNull();
  });

  it("are made from the file just saved, not from a second download", async () => {
    // The upload gets through, then the signal goes.
    vi.stubGlobal("fetch", async (_: string, init?: RequestInit) => {
      if (init?.method !== "POST") throw new TypeError("Failed to fetch");
      return Response.json({ card: card({ id: "new" }) });
    });
    const client = new QueryClient();
    const { result } = renderHook(() => useCardActions("t1"), {
      wrapper: ({ children }) => createElement(QueryClientProvider, { client }, children),
    });
    const saved = await result.current.add({
      countryCode: "TH",
      traveller: "Nur Aisyah",
      reference: "",
      arrivalDate: null,
      shared: false,
      file: new Blob(["png"], { type: "image/png" }),
    });
    expect(saved.offline).toBe(true);
    expect(await savedCardFile("t1", "new")).not.toBeNull();
    expect(localStorage.getItem("wayfare:arrival-cards:t1")).toContain("new");
  });
});

it("names the file for sending", () => {
  expect(cardFileName(card())).toBe("arrival-card-th-nur-aisyah.png");
  expect(cardFileName(card({ traveller: "美", mime: "application/pdf" }))).toBe(
    "arrival-card-th.pdf",
  );
});
