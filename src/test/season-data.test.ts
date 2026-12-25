import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { daysInMonth, type ClimateFile } from "@/lib/climate";
import { STORMS, ZONES } from "@/lib/season-data";
import { seasonsFor, spellTiming, staySeason, zoneFor } from "@/lib/seasons";

const MONTH_DAY = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const files = new Map(
  readdirSync("public/climate").map((name) => [
    name.slice(0, 2),
    JSON.parse(readFileSync(`public/climate/${name}`, "utf8")) as ClimateFile,
  ]),
);

/**
 * Towns where the official season is hardly wetter than the rest of the year, each looked at:
 * rain falls all year there, or autumn typhoons (Tokyo) and spring (Changsha) bring more of it.
 */
const EVEN = new Set([
  "JP Tokyo",
  "CN Changsha",
  "BN Bandar Seri Begawan",
  "IN Kodaikanal",
  "IN Mysore",
  "LK Kandy",
  "LK Nuwara Eliya",
  "MV Gan - Addu Atoll",
  "MV Male'",
  "KE Kericho",
  "KE Kisii",
  "KE Kisumu",
  "KE Nakuru",
  "VU Sola",
  "SB Auki",
  "US Hilo, Hawaii",
  "US Kailua, Hawaii",
]);

describe("official seasons", () => {
  it("has usable dates and a source for every zone", () => {
    for (const zone of ZONES) {
      const label = `${zone.country} ${zone.area}`;
      if (zone.source) expect(zone.source.url, label).toMatch(/^https?:\/\/\S+$/);
      const spells = [...(Array.isArray(zone.seasons) ? zone.seasons : []), ...(zone.rains ?? [])];
      for (const s of spells) expect(s.from, label).toMatch(MONTH_DAY);
      for (const r of zone.rains ?? []) expect(r.to, label).toMatch(MONTH_DAY);
      if (Array.isArray(zone.seasons))
        expect(new Set(zone.seasons.map((s) => s.from)).size, label).toBe(zone.seasons.length);
      for (const [lat, lng] of zone.near ?? []) {
        expect(Math.abs(lat), label).toBeLessThanOrEqual(60);
        expect(Math.abs(lng), label).toBeLessThanOrEqual(180);
      }
    }
    for (const storm of STORMS) {
      expect(storm.from).toMatch(MONTH_DAY);
      expect(storm.to).toMatch(MONTH_DAY);
      expect(storm.source.url).toMatch(/^https?:\/\/\S+$/);
    }
  });

  it("has seasons in the order they come round", () => {
    for (const zone of ZONES) {
      if (!Array.isArray(zone.seasons)) continue;
      const starts = zone.seasons.map((s) => s.from);
      const drops = starts.filter((from, i) => from < starts.at(i - 1)!).length;
      expect(drops, `${zone.country} ${zone.area}`).toBeLessThanOrEqual(1);
    }
  });

  it("agrees with the official monthly rain of the cities in each zone", () => {
    const odd: string[] = [];
    let compared = 0;
    for (const country of new Set(ZONES.map((z) => z.country))) {
      for (const city of files.get(country)?.cities ?? []) {
        const spot = { countryCode: country, lat: city.lat, lng: city.lng };
        if (!zoneFor(spot)) continue;
        const { seasons, rains } = seasonsFor(spot, city)!;
        const inside: number[] = [];
        const outside: number[] = [];
        for (let month = 0; month < 12; month++) {
          const date = `2027-${String(month + 1).padStart(2, "0")}-15`;
          const rainy = rains.length
            ? rains.some((r) => spellTiming(r, date, date).state === "all")
            : staySeason(seasons, date, date).seasons[0]!.kind === "rainy";
          (rainy ? inside : outside).push(city.rain[month]! / daysInMonth(month));
        }
        if (!inside.length || !outside.length) continue;
        compared += 1;
        const mean = (list: number[]) => list.reduce((sum, mm) => sum + mm, 0) / list.length;
        const name = `${country} ${city.name}`;
        if (mean(inside) < 1.6 * mean(outside) && !EVEN.has(name)) odd.push(name);
      }
    }
    expect(odd).toEqual([]);
    expect(compared).toBeGreaterThan(300);
  });

  it.each([
    ["JP", 35.01, 135.77, "Osaka, Kyoto and the Kinki region"],
    ["JP", 43.06, 141.35, "Hokkaido, which has no rainy season"],
    ["KR", 37.57, 126.98, "Seoul and central Korea"],
    ["CN", 31.23, 121.47, "Shanghai"],
    ["CN", 39.9, 116.4, "Beijing and northern China"],
    ["VN", 21.03, 105.85, "Hanoi and the Red River Delta"],
    ["VN", 15.88, 108.33, "Vietnam's central coast"],
    ["VN", 10.78, 106.7, "Ho Chi Minh City and the south"],
    ["TH", 9.51, 100.01, "Koh Samui and the southern Gulf coast"],
    ["PH", 10.72, 122.56, "Manila and the western Philippines"],
    ["US", 21.31, -157.86, "Hawaii"],
  ])("puts %s %f,%f in %s", (countryCode, lat, lng, area) => {
    expect(zoneFor({ countryCode, lat, lng })?.area).toBe(area);
  });

  it("leaves places its sources don't cover to their own rain", () => {
    // Kuala Lumpur, Surabaya, New York: no zone reaches them.
    expect(zoneFor({ countryCode: "MY", lat: 3.14, lng: 101.69 })).toBeNull();
    expect(zoneFor({ countryCode: "ID", lat: -7.25, lng: 112.75 })).toBeNull();
    expect(zoneFor({ countryCode: "US", lat: 40.71, lng: -74.01 })).toBeNull();
  });

  it("names the storm season only on coasts it reaches", () => {
    const storms = (countryCode: string, lat: number, lng: number) =>
      seasonsFor({ countryCode, lat, lng }, { rain: Array<number>(12).fill(100) })!.storms.map(
        (s) => `${s.name} ${s.from}`,
      );
    expect(storms("VN", 16.05, 108.2)).toEqual(["Typhoon season 06-01"]);
    expect(storms("VN", 12.24, 109.19)).toEqual(["Typhoon season 09-01"]);
    expect(storms("VN", 10.78, 106.7)).toEqual([]);
    expect(storms("US", 25.76, -80.19)).toEqual(["Hurricane season 06-01"]);
    expect(storms("US", 40.71, -74.01)).toEqual([]);
    expect(storms("CN", 39.9, 116.4)).toEqual([]);
    expect(storms("IN", 13.08, 80.27)).toEqual(["Cyclone season 10-01"]);
  });
});

describe("official averages (public/climate)", () => {
  it("has twelve sensible figures for every city", () => {
    let cities = 0;
    for (const [country, file] of files) {
      expect(country).toMatch(/^[A-Z]{2}$/);
      expect(file.service.name, country).toBeTruthy();
      for (const city of file.cities) {
        cities += 1;
        const label = `${country} ${city.name}`;
        expect(Boolean(city.id) !== Boolean(city.url), label).toBe(true);
        for (const list of [city.high, city.low, city.rain, city.rainDays ?? city.rain])
          expect(list.length, label).toBe(12);
        for (let m = 0; m < 12; m++) {
          expect(city.high[m]!, label).toBeGreaterThan(city.low[m]!);
          expect(city.high[m]!, label).toBeLessThan(52);
          expect(city.low[m]!, label).toBeGreaterThan(-60);
          expect(city.rain[m]!, label).toBeGreaterThanOrEqual(0);
          if (city.rainDays) expect(city.rainDays[m]!, label).toBeLessThanOrEqual(31);
        }
      }
    }
    expect(files.size).toBeGreaterThan(150);
    expect(cities).toBeGreaterThan(2000);
  });
});
