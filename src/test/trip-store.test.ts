import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TripStateResponse } from "@/lib/model";
import { tripActions } from "@/lib/trip-actions";
import {
  __resetStoresForTests,
  checkCopiesOutside,
  clearMemberCopy,
  getTripStore,
  nextUtcMidnight,
} from "@/lib/trip-store";

const TRIP_ID = "trip-1";

function state(overrides: Partial<TripStateResponse> = {}): TripStateResponse {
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
    rows: {
      day: [
        {
          id: "d1",
          date: "2027-03-12",
          destinationId: null,
          label: null,
          startPlaceId: null,
          ride: null,
          position: 1,
          version: 1,
          deleted: false,
          updatedAt: 0,
          updatedBy: null,
        },
      ],
    },
    ...overrides,
  };
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  __resetStoresForTests();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const ok = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
const fail = (status: number, error: string) =>
  Promise.resolve(new Response(JSON.stringify({ error }), { status }));

describe("trip store", () => {
  it("shows a change at once, sends it, then reads the new version", async () => {
    fetchMock.mockImplementationOnce(() => ok(state()));
    const store = getTripStore(TRIP_ID);
    await store.poll();
    expect(store.getSnapshot().days).toHaveLength(1);

    const actions = tripActions(TRIP_ID);
    const stopId = actions.addStop("d1", { text: "Dinner TBD" });
    expect(store.getSnapshot().stops.map((s) => s.text)).toEqual(["Dinner TBD"]);
    expect(store.getSnapshot().status).toBe("saving");

    fetchMock
      .mockImplementationOnce(() => ok({ version: 2 }))
      .mockImplementationOnce(() =>
        ok(
          state({
            version: 2,
            rows: {
              stop: [
                {
                  id: stopId,
                  dayId: "d1",
                  kind: "note",
                  placeId: null,
                  branchId: null,
                  text: "Dinner TBD",
                  slot: null,
                  time: null,
                  notes: null,
                  done: false,
                  travel: null,
                  position: 1,
                  version: 2,
                  deleted: false,
                  updatedAt: 1,
                  updatedBy: "u",
                },
              ],
            },
          }),
        ),
      );
    await vi.advanceTimersByTimeAsync(900);
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe(`/api/trips/${TRIP_ID}/ops`);
    expect(JSON.parse(init.body).ops[0]).toMatchObject({ op: "put", type: "stop", id: stopId });
    expect(fetchMock.mock.calls[2]![0]).toBe(`/api/trips/${TRIP_ID}/state?since=1`);
    expect(store.getSnapshot().status).toBe("synced");
    expect(store.getSnapshot().version).toBe(2);
  });

  it("keeps changes on the device while offline and survives a reload", async () => {
    fetchMock.mockImplementationOnce(() => ok(state()));
    const store = getTripStore(TRIP_ID);
    await store.poll();
    tripActions(TRIP_ID).updateDay("d1", { label: "Arrival day" });
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
    await vi.advanceTimersByTimeAsync(900);
    expect(store.getSnapshot().status).toBe("offline");
    expect(store.getSnapshot().pendingCount).toBe(1);

    __resetStoresForTests();
    const reopened = getTripStore(TRIP_ID);
    expect(reopened.getSnapshot().days[0]!.label).toBe("Arrival day");
    expect(reopened.getSnapshot().pendingCount).toBe(1);
  });

  it("doesn't put the trip back after signing out in another tab", async () => {
    fetchMock.mockImplementationOnce(() => ok(state()));
    const thisTab = getTripStore(TRIP_ID);
    await thisTab.poll();
    expect(window.localStorage.getItem(`wayfare:trip:${TRIP_ID}`)).not.toBeNull();
    window.localStorage.clear(); // the other tab signed out
    fetchMock.mockImplementationOnce(() => fail(401, "signed-out"));
    await thisTab.poll();
    expect(window.localStorage.getItem(`wayfare:trip:${TRIP_ID}`)).toBeNull();
  });

  it("pauses until midnight UTC when the free daily limit is reached", async () => {
    fetchMock.mockImplementationOnce(() => ok(state()));
    const store = getTripStore(TRIP_ID);
    await store.poll();
    tripActions(TRIP_ID).updateDay("d1", { label: "x" });
    fetchMock.mockImplementationOnce(() => fail(503, "daily-limit"));
    await vi.advanceTimersByTimeAsync(900);
    const snap = store.getSnapshot();
    expect(snap.status).toBe("paused");
    expect(snap.pausedUntil).toBe(nextUtcMidnight());
    expect(snap.pendingCount).toBe(1);
  });

  it("undoes changes the server refuses and reloads", async () => {
    fetchMock.mockImplementationOnce(() => ok(state()));
    const store = getTripStore(TRIP_ID);
    await store.poll();
    tripActions(TRIP_ID).updateDay("d1", { label: "Mine" });
    fetchMock
      .mockImplementationOnce(() => fail(403, "not-allowed"))
      .mockImplementationOnce(() => ok(state({ version: 3, myRole: "viewer" })));
    await vi.advanceTimersByTimeAsync(900);
    await vi.advanceTimersByTimeAsync(10);
    const snap = store.getSnapshot();
    expect(snap.days[0]!.label).toBeNull();
    expect(snap.myRole).toBe("viewer");
    expect(snap.canEdit).toBe(false);
    expect(snap.errorMessage).toMatch(/can't edit/);
  });

  it("closes the trip when access is lost, and keeps no copy to open offline", async () => {
    fetchMock.mockImplementation(() => ok(state()));
    const store = getTripStore(TRIP_ID);
    await store.poll();
    tripActions(TRIP_ID).updateDay("d1", { label: "Not sent yet" });
    expect(localStorage.getItem(`wayfare:trip:${TRIP_ID}`)).not.toBeNull();

    fetchMock.mockImplementation(() => fail(404, "trip-not-found"));
    await store.poll();
    expect(store.getSnapshot()).toMatchObject({ status: "gone", loaded: false, pendingCount: 0 });
    expect(store.getSnapshot().days).toEqual([]);
    expect(localStorage.getItem(`wayfare:trip:${TRIP_ID}`)).toBeNull();
    __resetStoresForTests();
    expect(getTripStore(TRIP_ID).getSnapshot().loaded).toBe(false);
  });

  it("opens and keeps the trip again for someone who is invited back", async () => {
    fetchMock.mockImplementation(() => ok(state()));
    const store = getTripStore(TRIP_ID);
    await store.poll();
    fetchMock.mockImplementation(() => fail(404, "trip-not-found"));
    await store.poll();
    fetchMock.mockImplementation(() => ok(state({ version: 3 })));
    store.refresh();
    await vi.advanceTimersByTimeAsync(10);
    expect(store.getSnapshot()).toMatchObject({ status: "synced", loaded: true });
    expect(localStorage.getItem(`wayfare:trip:${TRIP_ID}`)).toContain("Tokyo");

    clearMemberCopy(TRIP_ID);
    expect(localStorage.getItem(`wayfare:trip:${TRIP_ID}`)).toBeNull();
    expect(getTripStore(TRIP_ID)).not.toBe(store);
  });

  it("asks again about a closed trip only when somebody comes back to it", async () => {
    fetchMock.mockImplementation(() => fail(404, "trip-not-found"));
    const store = getTripStore(TRIP_ID);
    await store.poll();
    await store.poll();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // They joined in another tab, and open the trip here again.
    fetchMock.mockImplementation(() => ok(state()));
    const stop = store.start();
    await vi.advanceTimersByTimeAsync(10);
    expect(store.getSnapshot()).toMatchObject({ status: "synced", loaded: true });
    stop();
  });

  it("drops the copy of a trip that is off the person's list, once the server confirms it", async () => {
    const copy = (id: string) => localStorage.getItem(`wayfare:trip:${id}`);
    fetchMock.mockImplementation(() => ok(state()));
    for (const id of ["listed", "removed", "just-made"]) await getTripStore(id).poll();
    __resetStoresForTests();
    fetchMock.mockClear();

    // No signal: nothing is known, so nothing goes.
    fetchMock.mockImplementation(() => Promise.reject(new TypeError("Failed to fetch")));
    await checkCopiesOutside(["listed"]);
    expect(copy("removed")).not.toBeNull();

    fetchMock.mockClear();
    fetchMock.mockImplementation((url: string) =>
      url.includes("removed") ? fail(404, "trip-not-found") : ok({ version: 1, unchanged: true }),
    );
    await checkCopiesOutside(["listed"]);
    expect([copy("listed"), copy("removed"), copy("just-made")].map((c) => c !== null)).toEqual([
      true,
      false,
      true,
    ]);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/listed/"))).toBe(false);
  });

  it("reads a copy from before the view-only link was told once in full", async () => {
    fetchMock.mockImplementation(() => ok(state({ version: 7, viewLinkOn: true })));
    await getTripStore(TRIP_ID).poll();
    const key = `wayfare:trip:${TRIP_ID}`;
    const { viewLinkOn: _told, ...older } = JSON.parse(localStorage.getItem(key)!);
    const pending = [{ op: "put", type: "day", id: "d1", fields: { label: "Not sent yet" } }];
    localStorage.setItem(key, JSON.stringify({ ...older, pending }));
    __resetStoresForTests();
    const store = getTripStore(TRIP_ID);
    await store.poll();
    expect(String(fetchMock.mock.calls.at(-1)![0])).toMatch(/since=0$/);
    expect(store.getSnapshot().viewLinkOn).toBe(true);
    expect(store.getSnapshot().days[0]!.label).toBe("Not sent yet");
    await store.poll();
    expect(String(fetchMock.mock.calls.at(-1)![0])).toMatch(/since=7$/);
  });

  it("asks once more when a refresh comes while an older answer is on its way", async () => {
    let answer!: (response: unknown) => void;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const store = getTripStore(TRIP_ID);
    const first = store.poll();
    store.refresh();
    fetchMock.mockImplementation(() => ok(state({ version: 2, myRole: "viewer" })));
    answer(await ok(state()));
    await first;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]![0])).toMatch(/since=0$/);
    expect(store.getSnapshot().myRole).toBe("viewer");
  });

  it("moves stops up and down", async () => {
    fetchMock.mockImplementation(() => ok(state()));
    const store = getTripStore(TRIP_ID);
    await store.poll();
    const a = tripActions(TRIP_ID);
    const s1 = a.addStop("d1", { text: "1" });
    a.addStop("d1", { text: "2" });
    a.addStop("d1", { text: "3" });
    a.moveStop(s1, { direction: "down" });
    expect(store.getSnapshot().stops.map((s) => s.text)).toEqual(["2", "1", "3"]);
    a.moveStop(s1, { direction: "down" });
    expect(store.getSnapshot().stops.map((s) => s.text)).toEqual(["2", "3", "1"]);
    a.moveStop(s1, { direction: "down" });
    expect(store.getSnapshot().stops.map((s) => s.text)).toEqual(["2", "3", "1"]);
  });
});
