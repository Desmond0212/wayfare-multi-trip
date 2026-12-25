// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Database } from "@/server/db";
import { __resetGeoForTests, searchPlaces } from "@/server/geo";
import { ensureMigrated } from "@/server/migrations";
import { localD1 } from "@/test/local-d1";

let db: D1Database;
let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db, dispose } = await localD1());
  await ensureMigrated(db);
});
afterAll(async () => dispose());
beforeEach(() => __resetGeoForTests());

const SENSO_JI = {
  osm_type: "way",
  osm_id: 173154847,
  lat: "35.7134",
  lon: "139.7955",
  category: "amenity",
  type: "place_of_worship",
  name: "Sensō-ji",
  display_name: "Sensō-ji, Asakusa, Tokyo, Japan",
  address: { city: "Tokyo", country_code: "jp" },
};

describe("search cache", () => {
  it("answers the same search from D1 instead of asking OpenStreetMap again", async () => {
    const fetchImpl = vi.fn(async () => Response.json([SENSO_JI])) as unknown as typeof fetch;
    const ctx = { origin: "https://wayfare.test", fetchImpl, cache: db };
    const first = await searchPlaces({ q: "Senso-ji" }, ctx);
    const again = await searchPlaces({ q: "  senso-JI " }, ctx);
    expect(first.results.map((r) => r.ref)).toEqual(["W173154847"]);
    expect(again).toEqual(first);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("doesn't cache a refusal", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const refusing = vi.fn(
      async () => new Response("busy", { status: 429 }),
    ) as unknown as typeof fetch;
    await expect(
      searchPlaces(
        { q: "Okkio" },
        { origin: "https://wayfare.test", fetchImpl: refusing, cache: db },
      ),
    ).rejects.toMatchObject({ code: "lookup-busy" });
    __resetGeoForTests();
    const answering = vi.fn(async () => Response.json([])) as unknown as typeof fetch;
    const found = await searchPlaces(
      { q: "Okkio" },
      { origin: "https://wayfare.test", fetchImpl: answering, cache: db },
    );
    expect(found.results).toEqual([]);
    expect(answering).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("cache and the backup", () => {
  it("doesn't keep an empty Geoapify answer, so OpenStreetMap is asked again soon", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const refused = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("geoapify")
        ? Response.json({ results: [] })
        : new Response("busy", { status: 429 }),
    ) as unknown as typeof fetch;
    const first = await searchPlaces(
      { q: "Win Villa Coffee" },
      { origin: "https://wayfare.test", fetchImpl: refused, cache: db, geoapifyKey: "k" },
    );
    expect(first).toEqual({ results: [], source: "geoapify" });
    __resetGeoForTests();
    const answering = vi.fn(async () => Response.json([SENSO_JI])) as unknown as typeof fetch;
    const again = await searchPlaces(
      { q: "Win Villa Coffee" },
      { origin: "https://wayfare.test", fetchImpl: answering, cache: db, geoapifyKey: "k" },
    );
    expect(again.source).toBe("openstreetmap");
    expect(answering).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
