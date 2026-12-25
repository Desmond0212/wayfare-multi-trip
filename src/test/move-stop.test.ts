import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TripStateResponse } from "@/lib/model";
import { tripActions } from "@/lib/trip-actions";
import { __resetStoresForTests, getTripStore } from "@/lib/trip-store";

const TRIP_ID = "trip-move";
const row = { version: 1, deleted: false, updatedAt: 0, updatedBy: null };
const day = (id: string, position: number) => ({
  ...row,
  id,
  date: null,
  destinationId: null,
  label: null,
  startPlaceId: null,
  ride: null,
  position,
});

function state(): TripStateResponse {
  return {
    version: 1,
    trip: {
      id: TRIP_ID,
      title: "Tokyo",
      startDate: null,
      endDate: null,
      travellers: null,
      currency: "JPY",
      currencies: {},
      version: 1,
      updatedAt: 0,
      updatedBy: null,
    },
    myRole: "editor",
    members: [],
    prefs: { starred: [], walkLimitKm: 1.2 },
    rows: { day: [day("d1", 1), day("d2", 2)] },
  };
}

beforeEach(() => {
  window.localStorage.clear();
  __resetStoresForTests();
  // Sending changes isn't under test; leave them queued.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(state()), { status: 200 })),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("moving a stop to another day", () => {
  it("puts it at the end of that day, and Undo puts it back where it was", async () => {
    const store = getTripStore(TRIP_ID);
    await store.poll();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
    const actions = tripActions(TRIP_ID);
    actions.addStop("d1", { text: "A" });
    const b = actions.addStop("d1", { text: "B" });
    actions.addStop("d1", { text: "C" });
    actions.addStop("d2", { text: "X" });
    actions.addStop("d2", { text: "Y" });
    const inDay = (dayId: string) =>
      store
        .getSnapshot()
        .stops.filter((s) => s.dayId === dayId)
        .map((s) => s.text)
        .join("");

    const before = store.getSnapshot().stops.find((s) => s.id === b)!;
    actions.moveStop(b, { dayId: "d2" });
    expect(inDay("d1")).toBe("AC");
    expect(inDay("d2")).toBe("XYB");

    actions.moveStop(b, { dayId: before.dayId, position: before.position });
    expect(inDay("d1")).toBe("ABC");
    expect(inDay("d2")).toBe("XY");
  });
});
