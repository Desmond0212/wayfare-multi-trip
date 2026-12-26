import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { daysInMonth, nearestCity, type ClimateFile } from "@/lib/climate";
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
  // Taipei's mountains and Taiwan's small islands, wettest in autumn.
  "TW Anbu",
  "TW Zhuzihu",
  "TW Lanyu",
  "TW Pengjiayu",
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
  // The rainforest station on Maui, not the beach town on Oahu.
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
    ["VN", 16.46, 107.59, "Hue and Vietnam's north-central coast"],
    ["VN", 15.88, 108.33, "Da Nang, Nha Trang and the south-central coast"],
    ["VN", 11.57, 108.99, "Da Nang, Nha Trang and the south-central coast"],
    ["VN", 10.78, 106.7, "Ho Chi Minh City and the south"],
    ["TH", 9.51, 100.01, "Koh Samui and the southern Gulf coast"],
    ["PH", 10.72, 122.56, "Manila and the western Philippines"],
    ["PH", 15.49, 120.97, "Manila and the western Philippines"],
    ["PH", 15.76, 121.56, "the Pacific side of the Philippines"],
    ["PH", 9.31, 123.31, "the central Philippines"],
    ["PH", 9.65, 123.86, "Bohol, Leyte and Mindanao"],
    ["LK", 6.87, 81.05, "the north, east and southeast of Sri Lanka"],
    ["LK", 6.28, 81.29, "the north, east and southeast of Sri Lanka"],
    ["LK", 6.97, 80.77, "Colombo, Galle and the hill country"],
    ["LK", 5.95, 80.46, "Colombo, Galle and the hill country"],
    ["CN", 31.82, 117.23, "Hefei and the area north of the Yangtze"],
    ["US", 21.31, -157.86, "Hawaii"],
    ["TW", 25.11, 121.84, "Keelung, Jiufen and Yilan"],
    ["TW", 24.76, 121.76, "Keelung, Jiufen and Yilan"],
    ["TW", 25.04, 121.56, "Taiwan"],
    ["TW", 25.03, 121.62, "Taiwan"],
    ["OM", 17.02, 54.09, "Salalah and the Dhofar coast"],
    ["IN", 11.41, 76.7, "Kerala"],
    ["IN", 11.02, 76.96, "Tamil Nadu"],
    ["KE", -0.72, 36.43, "Nairobi and most of Kenya"],
    ["KE", -0.3, 36.08, "western Kenya"],
    ["KE", 3.12, 35.6, "Nairobi and most of Kenya"],
  ])("puts %s %f,%f in %s", (countryCode, lat, lng, area) => {
    expect(zoneFor({ countryCode, lat, lng })?.area).toBe(area);
  });

  it("leaves places its sources don't cover to their own rain", () => {
    // Kuala Lumpur, Surabaya, New York: no zone reaches them.
    expect(zoneFor({ countryCode: "MY", lat: 3.14, lng: 101.69 })).toBeNull();
    expect(zoneFor({ countryCode: "ID", lat: -7.25, lng: 112.75 })).toBeNull();
    expect(zoneFor({ countryCode: "US", lat: 40.71, lng: -74.01 })).toBeNull();
    // Thumrait, in the desert behind Dhofar's mountains, and Muscat.
    expect(zoneFor({ countryCode: "OM", lat: 17.67, lng: 54.03 })).toBeNull();
    expect(zoneFor({ countryCode: "OM", lat: 23.59, lng: 58.41 })).toBeNull();
  });

  it("names the storm season only on coasts it reaches", () => {
    const storms = (countryCode: string, lat: number, lng: number) =>
      seasonsFor({ countryCode, lat, lng }, { rain: Array<number>(12).fill(100) })!.storms.map(
        (s) => `${s.name} ${s.from}`,
      );
    expect(storms("VN", 16.05, 108.2)).toEqual(["Typhoon season 06-01"]);
    expect(storms("VN", 12.24, 109.19)).toEqual(["Typhoon season 09-01"]);
    expect(storms("VN", 10.78, 106.7)).toEqual([]);
    // Da Lat, Oaxaca City and Guadalajara are highlands behind a coast.
    expect(storms("VN", 11.94, 108.44)).toEqual([]);
    expect(storms("MX", 17.06, -96.73)).toEqual([]);
    expect(storms("MX", 20.67, -103.35)).toEqual([]);
    expect(storms("MX", 21.16, -86.85)).toEqual(["Hurricane season 06-01"]);
    expect(storms("MX", 20.68, -88.57)).toEqual(["Hurricane season 06-01"]);
    expect(storms("MX", 20.65, -105.23)).toEqual(["Hurricane season 05-15"]);
    // Not only in its peak months: December's have been among the worst.
    expect(storms("PH", 10.32, 123.89)).toEqual(["Typhoon season 05-01"]);
    expect(storms("US", 25.76, -80.19)).toEqual(["Hurricane season 06-01"]);
    expect(storms("US", 40.71, -74.01)).toEqual([]);
    expect(storms("CN", 39.9, 116.4)).toEqual([]);
    expect(storms("IN", 13.08, 80.27)).toEqual(["Cyclone season 10-01"]);
  });
});

describe("official averages (public/climate)", () => {
  // Over 100,000 small checks: on a busy computer they can take longer than the usual five seconds.
  it("has twelve sensible figures for every city", { timeout: 30_000 }, () => {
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

  it("finds a town's own averages where the service has its spot or height wrong", () => {
    const at = (code: string, lat: number, lng: number, metres: number) =>
      nearestCity(files.get(code)!.cities, { lat, lng }, metres)?.name ?? null;
    expect(at("MY", 5.4112, 100.3354, 14)).toBe("Pulau Pinang");
    expect(at("PE", -16.399, -71.5375, 2397)).toBe("Arequipa");
    expect(at("BT", 27.4661, 89.6419, 2325)).toBe("Thimphu");
    expect(at("PT", 32.6496, -16.9086, 32)).toBe("Funchal");
    expect(at("BD", 22.3384, 91.8317, 15)).toBe("Chittagong");
    expect(at("US", 40.7127, -74.006, 10)).toBe("New York City, New York");
    // A station on a hilltop isn't the beach's; nor is Maui's rainforest Oahu's.
    expect(at("IT", 42.8129, 10.3167, 5)).toBeNull();
    expect(at("US", 21.402, -157.739, 5)).toBe("Honolulu, Hawaii");
    // Places the service lists under the country they belong to.
    expect(at("FO", 62.01, -6.77, 60)).toBe("Torshavn");
    expect(at("PR", 18.4663, -66.1057, 5)).toBe("San Juan, Puerto Rico");
    expect(at("US", 18.4663, -66.1057, 5)).toBe("San Juan, Puerto Rico");
    expect(at("MX", 15.7533, -96.1344, 8)).toBe("Huatulco");
    // Days with a report, not days with rain: "25 of 30 days" for November's 18 mm.
    expect(files.get("NP")!.cities.find((c) => c.name === "Pokhara")!.rainDays).toBeNull();
    // The service gives the beach town Huatulco the position of Oaxaca City, in the mountains.
    expect(at("MX", 17.0605, -96.7253, 1555)).not.toBe("Huatulco");
  });
});
