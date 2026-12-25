import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getNormals,
  monthlyFromDaily,
  nearestCity,
  type ClimateCity,
  type ClimateFile,
} from "@/lib/climate";

const twelve = (value: number) => Array<number>(12).fill(value);
const city = (name: string, lat: number, lng: number, elevation: number | null): ClimateCity => ({
  id: 7,
  name,
  lat,
  lng,
  elevation,
  years: "1991-2020",
  high: twelve(30),
  low: twelve(20),
  rain: twelve(100),
  rainDays: twelve(10),
});
const NOW = new Date("2027-03-12T00:00:00Z");
const DALAT = { countryCode: "VN", lat: 11.94, lng: 108.44 };

/** Ten years of the same day, as the archive answers. */
function archive(rain = 0) {
  const time: string[] = [];
  for (let day = Date.UTC(2017, 0, 1); day < Date.UTC(2027, 0, 1); day += 86_400_000)
    time.push(new Date(day).toISOString().slice(0, 10));
  return {
    daily: {
      time,
      temperature_2m_max: time.map(() => 24),
      temperature_2m_min: time.map(() => 14),
      precipitation_sum: time.map(() => rain),
    },
  };
}

function serve(files: Record<string, ClimateFile | number>, history: unknown = archive()) {
  const fetch = vi.fn(async (url: string) => {
    if (url.startsWith("https://archive-api.open-meteo.com/"))
      return new Response(JSON.stringify(history));
    const file = files[url] ?? 404;
    return typeof file === "number" ? new Response("", { status: file }) : Response.json(file);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("nearestCity", () => {
  const coast = city("Coast", 11.9, 108.6, 5);
  const hill = city("Hill", 11.9, 108.3, 1500);
  it("takes the nearest city at about the same height", () => {
    expect(nearestCity([coast, hill], DALAT, 1475)?.name).toBe("Hill");
    expect(nearestCity([coast], DALAT, 1475)).toBeNull();
  });
  it("doesn't reach over 40 km", () => {
    expect(nearestCity([city("Far", 11.5, 108.44, 1475)], DALAT, 1475)).toBeNull();
  });
  it("wants the same town when the height isn't known", () => {
    expect(nearestCity([hill], DALAT, null)).toBeNull();
    expect(nearestCity([city("Same", 11.95, 108.45, 1500)], DALAT, null)?.name).toBe("Same");
  });
});

describe("monthlyFromDaily", () => {
  it("averages by month and counts real rainy days", () => {
    const tropics = monthlyFromDaily(archive(5), 11.9)!;
    expect(tropics.high).toEqual(twelve(24));
    expect(tropics.rain[0]).toBe(155);
    // 5 mm is drizzle to a model in the tropics, and rain further north.
    expect(tropics.rainDays).toEqual(twelve(0));
    expect(monthlyFromDaily(archive(5), 48)!.rainDays![0]).toBe(31);
  });
  it("gives nothing rather than half a year", () => {
    const { daily } = archive();
    const until = daily.time.findIndex((d) => d.startsWith("2017-07"));
    expect(
      monthlyFromDaily({ daily: { ...daily, time: daily.time.slice(0, until) } }, 12),
    ).toBeNull();
    expect(monthlyFromDaily({}, 12)).toBeNull();
  });
});

describe("getNormals", () => {
  const vietnam: ClimateFile = {
    service: { name: "Viet Nam Meteorological and Hydrological Administration" },
    cities: [city("Da Lat", 11.95, 108.45, 1500)],
  };

  it("uses the country's official figures, then the copy on the device", async () => {
    const fetch = serve({ "/climate/VN.json": vietnam });
    const normals = await getNormals(DALAT, 1475, NOW);
    expect(normals?.source).toEqual({
      kind: "official",
      city: "Da Lat",
      service: "Viet Nam Meteorological and Hydrological Administration",
      url: "https://worldweather.wmo.int/en/city.html?cityId=7",
      wmo: true,
      licence: null,
      years: "1991-2020",
    });
    expect(await getNormals(DALAT, 1475, NOW)).toEqual(normals);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("links to the table of a city from outside the WMO's service", async () => {
    const { id: _id, ...taipei } = city("Taipei", 25.03, 121.5, 6);
    serve({
      "/climate/TW.json": {
        service: {
          name: "Central Weather Administration, Taiwan",
          licence: { name: "Open Government Data License", url: "https://data.gov.tw/license" },
        },
        cities: [{ ...taipei, url: "https://data.gov.tw/en/datasets/9208" }],
      },
    });
    const normals = await getNormals({ countryCode: "TW", lat: 25.03, lng: 121.56 }, 9, NOW);
    expect(normals?.source).toMatchObject({
      url: "https://data.gov.tw/en/datasets/9208",
      wmo: false,
      licence: { name: "Open Government Data License" },
    });
  });

  it("estimates where no official city is near, and says from which years", async () => {
    const fetch = serve({});
    const normals = await getNormals(DALAT, 1475, NOW);
    expect(normals?.source).toEqual({ kind: "estimate", years: "2017-2026" });
    const url = new URL(fetch.mock.calls[1]![0]);
    expect(url.searchParams.get("start_date")).toBe("2017-01-01");
    expect(url.searchParams.get("end_date")).toBe("2026-12-31");
    expect(url.searchParams.get("latitude")).toBe("11.94");
  });

  it("takes a web page in place of the file for no file", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.startsWith("/climate/")
          ? new Response("<!doctype html>", { headers: { "content-type": "text/html" } })
          : Response.json(archive()),
      ),
    );
    expect((await getNormals(DALAT, 1475, NOW))?.source.kind).toBe("estimate");
  });

  it("doesn't estimate just because the official file can't be reached", async () => {
    const fetch = serve({ "/climate/VN.json": 503 });
    expect(await getNormals(DALAT, 1475, NOW)).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(0);
  });

  it("gives up on a file that never comes, and can be asked again", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_, reject) =>
            init?.signal?.addEventListener("abort", () => reject(new Error("stopped"))),
          ),
      ),
    );
    const asked = getNormals(DALAT, 1475, NOW);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await asked).toBeNull();
    vi.useRealTimers();
    serve({ "/climate/VN.json": vietnam });
    expect((await getNormals(DALAT, 1475, NOW))?.source.kind).toBe("official");
  });

  it("doesn't keep the plain's averages for a hill town whose height came late", async () => {
    const plain = { ...vietnam, cities: [city("Plain", 11.95, 108.45, 20)] };
    serve({ "/climate/VN.json": plain });
    expect((await getNormals(DALAT, null, NOW))?.source).toMatchObject({ city: "Plain" });
    expect((await getNormals(DALAT, 1475, NOW))?.source.kind).toBe("estimate");
  });

  it("asks again after a month, and when the height was missing", async () => {
    const fetch = serve({});
    await getNormals(DALAT, null, NOW);
    expect(localStorage.length).toBe(0);
    await getNormals(DALAT, 1475, NOW);
    expect(fetch).toHaveBeenCalledTimes(4);
    await getNormals(DALAT, 1475, new Date("2027-04-10T00:00:00Z"));
    expect(fetch).toHaveBeenCalledTimes(4);
    await getNormals(DALAT, 1475, new Date("2027-04-12T00:00:00Z"));
    expect(fetch).toHaveBeenCalledTimes(6);
  });
});
