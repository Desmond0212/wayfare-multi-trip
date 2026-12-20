import { describe, expect, it } from "vitest";
import { buildDayChain } from "@/lib/day-route";
import { activeEditors, presenceLine } from "@/lib/presence";
import { member, place, stop } from "@/test/plan-fixtures";

const places = new Map([
  ["p1", place("p1", "Ichiran", 35.66, 139.7)],
  ["p2", place("p2", "Shibuya Sky", 35.658, 139.702)],
  ["p3", place("p3", "Somewhere unpinned", null, null)],
  [
    "p4",
    place("p4", "Blue Bottle", null, null, {
      branches: [
        { id: "b1", name: "Shinjuku", lat: 35.69, lng: 139.7 },
        { id: "b2", name: "Shibuya", lat: 35.659, lng: 139.703 },
      ],
    }),
  ],
]);

describe("buildDayChain", () => {
  it("gives the first stop no leg when the day has no start, and skips notes", () => {
    const stops = [
      stop("s1", "d", 0, { placeId: "p1" }),
      stop("n", "d", 1, { kind: "note", text: "Buy a Suica" }),
      stop("s2", "d", 2, { placeId: "p2" }),
    ];
    const { legs } = buildDayChain(stops, places, null);
    expect(legs).toHaveLength(1);
    expect(legs[0]).toMatchObject({
      toStopId: "s2",
      from: { label: "Ichiran" },
      to: { label: "Shibuya Sky" },
    });
  });

  it("starts from the day's start point", () => {
    const start = { coords: { lat: 35.65, lng: 139.7 }, label: "Hotel" };
    const { legs } = buildDayChain([stop("s1", "d", 0, { placeId: "p1" })], places, start);
    expect(legs[0]).toMatchObject({ toStopId: "s1", from: { label: "Hotel" } });
  });

  it("breaks the chain around a place without a pin", () => {
    const stops = [
      stop("s1", "d", 0, { placeId: "p1" }),
      stop("s2", "d", 1, { placeId: "p3" }),
      stop("s3", "d", 2, { placeId: "p2" }),
    ];
    const { legs } = buildDayChain(stops, places, null);
    expect(legs).toEqual([
      { toStopId: "s2", broken: "unlocated-to" },
      { toStopId: "s3", broken: "unlocated-from" },
    ]);
  });

  it("picks the nearest branch unless one was chosen", () => {
    const stops = [stop("s1", "d", 0, { placeId: "p2" }), stop("s2", "d", 1, { placeId: "p4" })];
    const near = buildDayChain(stops, places, null);
    expect(near.legs[0]).toMatchObject({ to: { coords: { lat: 35.659 } } });
    const chosen = buildDayChain([stops[0]!, { ...stops[1]!, branchId: "b1" }], places, null);
    expect(chosen.legs[0]).toMatchObject({ to: { coords: { lat: 35.69 } } });
  });

  it("from my location, skips stops already done at the top of the day", () => {
    const me = { coords: { lat: 35.65, lng: 139.7 }, label: "My location" };
    const stops = [
      stop("s1", "d", 0, { placeId: "p1", done: true }),
      stop("s2", "d", 1, { placeId: "p2" }),
    ];
    const { legs } = buildDayChain(stops, places, me, { skipDoneFromStart: true });
    expect(legs).toHaveLength(1);
    expect(legs[0]).toMatchObject({ toStopId: "s2", from: { label: "My location" } });
  });
});

describe("presence", () => {
  const now = 1_000_000;
  it("lists other editors active in the last minute", () => {
    const members = [
      member("me", "Desmond", "owner", now),
      member("u1", "Mei", "editor", now - 30_000),
      member("u2", "Ken", "editor", now - 120_000),
      member("u3", "Ana", "viewer", now),
    ];
    const editors = activeEditors(members, "me", now);
    expect(editors.map((m) => m.name)).toEqual(["Mei"]);
    expect(presenceLine(editors)).toBe("Mei is editing");
  });
  it("words several editors", () => {
    const m = (n: string) => member(n, n, "editor", now);
    expect(presenceLine([])).toBeNull();
    expect(presenceLine([m("A"), m("B")])).toBe("A and B are editing");
    expect(presenceLine([m("A"), m("B"), m("C"), m("D")])).toBe("A, B and 2 others are editing");
  });
});
