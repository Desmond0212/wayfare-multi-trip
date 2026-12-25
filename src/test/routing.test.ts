import { beforeEach, describe, expect, it, vi } from "vitest";
import { __resetRoutingForTests, getDrive, getWalk } from "@/lib/routing";
import { clearTripCopies } from "@/lib/trip-store";

const a = { lat: 35.6595, lng: 139.7005 };
const b = { lat: 35.6614, lng: 139.704 };
const far = { lat: 35.6812, lng: 139.7671 };

function osrm(km: number, minutes: number) {
  return new Response(
    JSON.stringify({ code: "Ok", routes: [{ distance: km * 1000, duration: minutes * 60 }] }),
  );
}

beforeEach(() => {
  localStorage.clear();
  __resetRoutingForTests();
});

describe("walking and driving", () => {
  it("asks for each route once, and keeps it on the device", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes("routed-car") ? osrm(6.1, 14) : osrm(0.65, 9),
    );
    const f = fetchImpl as unknown as typeof fetch;
    expect(await getWalk(a, b, { fetchImpl: f })).toEqual({ km: 0.65, minutes: 9 });
    expect(await getDrive(a, b, { fetchImpl: f })).toEqual({ km: 6.1, minutes: 14 });
    await getWalk(a, b, { fetchImpl: f });
    expect(fetchImpl).toHaveBeenCalledTimes(2);

    __resetRoutingForTests(); // a fresh page still has the device's copies
    await getWalk(a, b, { fetchImpl: f });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("runs one request at a time and shares duplicate requests", async () => {
    let running = 0;
    let most = 0;
    const fetchImpl = vi.fn(async () => {
      running += 1;
      most = Math.max(most, running);
      await new Promise((r) => setTimeout(r, 5));
      running -= 1;
      return osrm(0.5, 7);
    });
    const f = fetchImpl as unknown as typeof fetch;
    await Promise.all([
      getWalk(a, b, { fetchImpl: f }),
      getWalk(a, b, { fetchImpl: f }),
      getWalk(b, a, { fetchImpl: f }),
      getWalk(a, far, { fetchImpl: f }),
    ]);
    expect(most).toBe(1);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("leaves a second between requests, as the service asks", async () => {
    vi.useFakeTimers();
    try {
      __resetRoutingForTests(1000);
      const starts: number[] = [];
      const f = vi.fn(async () => {
        starts.push(Date.now());
        return osrm(0.5, 7);
      }) as unknown as typeof fetch;
      const all = Promise.all([
        getWalk(a, b, { fetchImpl: f }),
        getWalk(b, a, { fetchImpl: f }),
        getWalk(a, far, { fetchImpl: f }),
      ]);
      await vi.runAllTimersAsync();
      await all;
      expect(starts[1]! - starts[0]!).toBeGreaterThanOrEqual(1000);
      expect(starts[2]! - starts[1]!).toBeGreaterThanOrEqual(1000);
    } finally {
      vi.useRealTimers();
    }
  });

  it("gives null, not a guess, when the service can't answer", async () => {
    const offline = vi.fn(async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;
    expect(await getWalk(a, far, { fetchImpl: offline })).toBeNull();
    const noRoute = vi.fn(async () => Response.json({ code: "NoRoute", routes: [] }));
    expect(await getDrive(a, far, { fetchImpl: noRoute as unknown as typeof fetch })).toBeNull();
  });

  it("doesn't queue requests while the phone knows it's offline", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const f = vi.fn(async () => osrm(1, 1));
    expect(await getWalk(a, b, { fetchImpl: f as unknown as typeof fetch })).toBeNull();
    expect(f).not.toHaveBeenCalled();
    online.mockRestore();
    expect(await getWalk(a, b, { fetchImpl: f as unknown as typeof fetch })).not.toBeNull();
  });

  it("writes nothing down about a way from where the phone is, nor after signing out", async () => {
    const fetchImpl = vi.fn(async () => osrm(0.5, 7)) as unknown as typeof fetch;
    await getWalk(a, b, { fetchImpl, keep: false });
    await getWalk(a, b, { fetchImpl, keep: false });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("wayfare:routes")).toBeNull();
    await getWalk(b, a, { fetchImpl });
    clearTripCopies();
    await getWalk(a, far, { fetchImpl });
    const kept = JSON.parse(localStorage.getItem("wayfare:routes")!) as object;
    expect(Object.keys(kept)).toHaveLength(1);
  });
});
