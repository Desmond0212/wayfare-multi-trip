import { beforeEach, describe, expect, it, vi } from "vitest";
import { legText } from "@/components/plan/plan-utils";
import { __resetRoutingForTests, classifyLeg, getLeg } from "@/lib/routing";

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

describe("classifyLeg", () => {
  it("uses the route distance when there is one", () => {
    expect(classifyLeg({ straightKm: 0.5, routeKm: 0.9, limitKm: 1 })).toBe("walk");
    expect(classifyLeg({ straightKm: 0.5, routeKm: 1.4, limitKm: 1 })).toBe("ride");
  });
  it("only says likely when it has the straight line", () => {
    expect(classifyLeg({ straightKm: 0.8, limitKm: 1 })).toBe("likely-walk");
    expect(classifyLeg({ straightKm: 1.8, limitKm: 1 })).toBe("likely-ride");
  });
});

describe("getLeg", () => {
  it("caches routes so the same leg is fetched once", async () => {
    const fetchImpl = vi.fn(async () => osrm(0.65, 9));
    const first = await getLeg(a, b, 1.2, fetchImpl as unknown as typeof fetch);
    expect(first).toMatchObject({ source: "route", routeKm: 0.65, minutes: 9, verdict: "walk" });
    await getLeg(a, b, 1.2, fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    __resetRoutingForTests(); // a fresh page still has the device cache
    await getLeg(a, b, 1.2, fetchImpl as unknown as typeof fetch);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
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
      getLeg(a, b, 1, f),
      getLeg(a, b, 1, f),
      getLeg(b, a, 1, f),
      getLeg(a, far, 1, f),
    ]);
    expect(most).toBe(1);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("asks for a driving time when the walk is too long", async () => {
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes("routed-car") ? osrm(6.1, 14) : osrm(5.8, 75),
    );
    const leg = await getLeg(a, far, 1.2, fetchImpl as unknown as typeof fetch);
    expect(leg).toMatchObject({ verdict: "ride", carMinutes: 14 });
  });

  it("falls back to the straight line, without a time, when offline", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("offline");
    });
    const leg = await getLeg(a, far, 1.2, fetchImpl as unknown as typeof fetch);
    expect(leg.source).toBe("straight-line");
    expect(leg.minutes).toBeUndefined();
    expect(leg.verdict).toBe("likely-ride");
  });
});

describe("legText", () => {
  it("describes a walk", () => {
    const text = legText(
      { straightKm: 0.5, routeKm: 0.65, minutes: 9, source: "route", verdict: "walk" },
      "taxi",
    );
    expect(text.main).toBe("650 m · 9 min walk");
  });
  it("says Grab only where Grab runs", () => {
    const leg = {
      straightKm: 3,
      routeKm: 3.8,
      minutes: 50,
      carMinutes: 14,
      source: "route",
      verdict: "ride",
    } as const;
    expect(legText(leg, "Grab").main).toContain("3.8 km · ~14 min drive");
    expect(legText(leg, "Grab").hint).toBe("book a Grab");
    expect(legText(leg, "taxi").hint).toBe("take a taxi");
  });
  it("labels the straight-line fallback and gives no time", () => {
    const text = legText(
      { straightKm: 1.4, source: "straight-line", verdict: "likely-ride" },
      "taxi",
    );
    expect(text.main).toBe("≈ 1.4 km straight line — route unavailable");
    expect(text.main).not.toMatch(/min/);
  });
});
