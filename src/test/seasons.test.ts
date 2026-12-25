import { describe, expect, it } from "vitest";
import {
  fourSeasons,
  rainExtremes,
  rainSeasons,
  rainyAnswer,
  rainySpells,
  seasonsFor,
  spellTiming,
  staySeason,
  usualMonths,
  type PlaceSeasons,
} from "@/lib/seasons";

const TOKYO = { countryCode: "JP", lat: 35.68, lng: 139.76 };
const HANOI = { countryCode: "VN", lat: 21.03, lng: 105.85 };
const TAIPEI = { countryCode: "TW", lat: 25.03, lng: 121.57 };
const flat = Array<number>(12).fill(60);

const names = (rain: number[]) => rainSeasons(rain).map((s) => `${s.kind} ${s.from}`);
const official = (spot: typeof TOKYO) => seasonsFor(spot, null)!;

describe("fourSeasons", () => {
  it("starts spring in March in the north and September in the south", () => {
    expect(fourSeasons(48).map((s) => `${s.from} ${s.name}`)).toEqual([
      "03-01 Spring",
      "06-01 Summer",
      "09-01 Autumn",
      "12-01 Winter",
    ]);
    expect(fourSeasons(-34).map((s) => s.name)).toEqual(["Autumn", "Winter", "Spring", "Summer"]);
  });
});

describe("rainSeasons", () => {
  it("reads a wet and a dry season from the monthly rain", () => {
    // Ho Chi Minh City and Darwin.
    expect(names([12, 8, 18, 57, 202, 224, 231, 219, 273, 240, 128, 41])).toEqual([
      "rainy 05-01",
      "dry 12-01",
    ]);
    expect(names([471, 412, 318, 106, 22, 1, 0, 5, 14, 70, 142, 270])).toEqual([
      "dry 04-01",
      "rainy 11-01",
    ]);
  });
  it("finds two rainy seasons a year", () => {
    expect(names([50, 40, 90, 210, 180, 40, 20, 25, 30, 130, 170, 50])).toEqual([
      "rainy 03-01",
      "dry 06-01",
      "rainy 10-01",
      "dry 12-01",
    ]);
  });
  it("counts the wetter-than-average months at the ends of a season", () => {
    // Harare.
    const rain = [190.8, 176.3, 99.1, 37.2, 7.4, 1.8, 2.3, 2.9, 6.5, 40.4, 93.2, 182.7];
    expect(names(rain)).toEqual(["dry 04-01", "rainy 11-01"]);
  });
  it("keeps one short wet peak in a dry year, and joins months around one odd month", () => {
    // Praia and Cancún.
    expect(names([1, 2, 0, 0, 0, 1, 8, 60, 112, 21, 7, 8])).toEqual(["rainy 08-01", "dry 10-01"]);
    expect(
      names([136.4, 45.7, 52.7, 37.9, 88, 137.5, 57, 109.5, 224.6, 221.1, 131.6, 95.7]),
    ).toEqual(["dry 02-01", "rainy 06-01"]);
    // One wet month on its own, away from the real rainy season.
    expect(names([20, 120, 20, 20, 20, 150, 200, 220, 200, 150, 20, 20])).toEqual([
      "rainy 06-01",
      "dry 11-01",
    ]);
  });
  it("names no season where every month is wet, or none is", () => {
    // Kuala Lumpur and Lima.
    expect(names([223, 198, 290, 285, 214, 141, 142, 165, 200, 267, 316, 285])).toEqual([
      "always-wet 01-01",
    ]);
    expect(names([1, 0, 0, 0, 0, 1, 1, 2, 1, 0, 0, 0])).toEqual(["always-dry 01-01"]);
  });
});

describe("staySeason", () => {
  const four = fourSeasons(35);
  it("gives one season well inside it", () => {
    const { seasons, change } = staySeason(four, "2027-04-05", "2027-04-12");
    expect(seasons.map((s) => s.name)).toEqual(["Spring"]);
    expect(change).toBeNull();
  });
  it("sees a season start during, just after and just before the stay", () => {
    expect(staySeason(four, "2027-05-28", "2027-06-04").change).toMatchObject({
      when: "during",
      date: "2027-06-01",
      before: { name: "Spring" },
      after: { name: "Summer" },
    });
    expect(staySeason(four, "2027-05-10", "2027-05-18").change).toMatchObject({ when: "soon" });
    expect(staySeason(four, "2027-05-10", "2027-05-17").change).toBeNull();
    expect(staySeason(four, "2027-06-14", "2027-06-20").change).toMatchObject({ when: "just" });
    expect(staySeason(four, "2027-06-15", "2027-06-20").change).toBeNull();
  });
  it("counts the first day, and days of the stay already gone, as during it", () => {
    const first = staySeason(four, "2027-06-01", "2027-06-08").change;
    expect(first).toMatchObject({ when: "during", date: "2027-06-01" });
    const begun = staySeason(four, "2027-06-03", "2027-06-10", "2027-05-28").change;
    expect(begun).toMatchObject({ when: "during", date: "2027-06-01" });
    expect(staySeason(four, "2027-06-03", "2027-06-10").change).toMatchObject({ when: "just" });
    // Long under way: no longer changing.
    expect(staySeason(four, "2027-07-20", "2027-07-30", "2027-05-28").change).toBeNull();
  });
  it("lists the seasons rather than one change on a stay through three", () => {
    const { seasons, change } = staySeason(four, "2027-02-20", "2027-06-10");
    expect(seasons.map((s) => s.name)).toEqual(["Winter", "Spring", "Summer"]);
    expect(change).toBeNull();
  });
  it("works over New Year and through several seasons", () => {
    expect(staySeason(four, "2026-12-28", "2027-01-05").seasons.map((s) => s.name)).toEqual([
      "Winter",
    ]);
    expect(staySeason(four, "2027-05-20", "2027-12-02").seasons.map((s) => s.name)).toEqual([
      "Spring",
      "Summer",
      "Autumn",
      "Winter",
    ]);
  });
});

describe("spellTiming", () => {
  const wet = { from: "11-01", to: "04-30" };
  it("handles a spell that runs over New Year", () => {
    expect(spellTiming(wet, "2027-01-10", "2027-01-20").state).toBe("all");
    expect(spellTiming(wet, "2027-04-25", "2027-05-05")).toEqual({
      state: "part",
      from: "2026-11-01",
      to: "2027-04-30",
    });
    expect(spellTiming(wet, "2027-07-01", "2027-07-08").state).toBe("outside");
  });
  it("takes the end of February to include the 29th", () => {
    const spell = { from: "12-01", to: "02-28" };
    expect(spellTiming(spell, "2028-02-20", "2028-02-29").state).toBe("all");
    expect(spellTiming(spell, "2027-02-20", "2027-03-01").state).toBe("part");
  });
  it("calls two weeks either side near", () => {
    expect(spellTiming(wet, "2027-05-14", "2027-05-20").state).toBe("near");
    expect(spellTiming(wet, "2027-05-15", "2027-05-20").state).toBe("outside");
    expect(spellTiming(wet, "2027-10-10", "2027-10-18").state).toBe("near");
    expect(spellTiming(wet, "2027-10-10", "2027-10-17").state).toBe("outside");
  });
});

describe("rainyAnswer", () => {
  const ask = (place: PlaceSeasons, from: string, to: string, rain: number[] | null = null) =>
    rainyAnswer(place, from, to, rain);

  it("says when the rainy season covers the stay, part of it, or none", () => {
    expect(ask(official(HANOI), "2027-07-01", "2027-07-08")).toMatchObject({ state: "yes" });
    expect(ask(official(HANOI), "2027-04-28", "2027-05-04")).toMatchObject({ state: "partly" });
    expect(ask(official(HANOI), "2027-04-15", "2027-04-20")).toMatchObject({ state: "close" });
    expect(ask(official(HANOI), "2027-01-05", "2027-01-12")).toMatchObject({
      state: "no",
      spells: [{ from: "05-01", to: "10-31" }],
    });
  });
  it("knows Japan's rains inside its four seasons", () => {
    expect(ask(official(TOKYO), "2027-06-20", "2027-06-27")).toMatchObject({
      state: "yes",
      spells: [{ name: "Rainy season (tsuyu)", from: "06-07", to: "07-19" }],
    });
    expect(ask(official(TOKYO), "2027-04-01", "2027-04-08")).toMatchObject({ state: "no" });
  });
  it("counts rains that follow each other as one wet stay", () => {
    const answer = ask(official(TAIPEI), "2027-06-26", "2027-07-05");
    expect(answer).toMatchObject({ state: "yes" });
    expect(answer && "spells" in answer && answer.spells.length).toBe(2);
    expect(ask(official(TAIPEI), "2027-09-26", "2027-10-05")).toMatchObject({ state: "partly" });
  });
  it("joins rainy seasons that follow each other, also over New Year", () => {
    const seasons = [
      { kind: "rainy" as const, name: "First", from: "11-01" },
      { kind: "rainy" as const, name: "Second", from: "02-01" },
      { kind: "dry" as const, name: "Dry", from: "05-01" },
    ];
    expect(rainySpells({ seasons, rains: [] })).toEqual([
      { name: "Rainy season", from: "11-01", to: "04-30" },
    ]);
  });
  it("doesn't pass off a very wet month as dry because it's outside the season", () => {
    const rain = [60, 57, 116, 134, 140, 168, 156, 155, 225, 235, 96, 58];
    expect(ask(official(TOKYO), "2027-10-08", "2027-10-16", rain)).toMatchObject({
      state: "still-wet",
      months: [9],
      spells: [{ from: "06-07" }],
    });
    // Cherry blossom time gets 116 mm, but no more than an average month.
    expect(ask(official(TOKYO), "2027-03-25", "2027-03-31", rain)).toMatchObject({
      state: "no",
      dry: false,
    });
    expect(
      ask(official(TOKYO), "2027-01-10", "2027-02-10", [...rain].fill(59, 0, 2)),
    ).toMatchObject({ state: "no", dry: true });
  });
  it("calls a month wet when the rainy season has drier ones", () => {
    // Colombo.
    const rain = [58, 73, 128, 246, 392, 185, 122, 120, 245, 365, 414, 176];
    const colombo = seasonsFor({ countryCode: "LK", lat: 6.93, lng: 79.85 }, { rain })!;
    expect(ask(colombo, "2027-03-20", "2027-04-16", rain)).toMatchObject({
      state: "still-wet",
      months: [2, 3],
    });
    expect(ask(colombo, "2027-01-20", "2027-01-26", rain)).toMatchObject({ state: "no" });
  });
  it("calls 200 mm a wet month, however wet the season is", () => {
    // Keelung: its rainy season is to February, but it rains on 19 days of March too.
    const rain = [328, 350, 274, 211, 284, 290, 120, 211, 390, 378, 397, 357];
    const keelung = seasonsFor({ countryCode: "TW", lat: 25.13, lng: 121.74 }, { rain })!;
    expect(ask(keelung, "2027-03-18", "2027-03-22", rain)).toMatchObject({
      state: "still-wet",
      months: [2],
    });
    expect(ask(keelung, "2027-07-18", "2027-07-22", rain)).toMatchObject({ state: "no" });
  });
  it("keeps what the source says about a rainy season with its rain", () => {
    const seasons = [
      { kind: "rainy" as const, name: "Khareef", from: "06-21", note: "Drizzle and fog." },
      { kind: "dry" as const, name: "Dry", from: "09-22" },
    ];
    expect(rainySpells({ seasons, rains: [] })).toEqual([
      { name: "Khareef", from: "06-21", to: "09-21", note: "Drizzle and fog." },
    ]);
  });
  it("falls back to the wettest months where no season has a name", () => {
    const paris = seasonsFor({ countryCode: "FR", lat: 48.86, lng: 2.35 }, null)!;
    expect(ask(paris, "2027-07-01", "2027-07-05")).toBeNull();
    expect(ask(paris, "2027-07-01", "2027-07-05", flat)).toEqual({ state: "even" });
    // Chengdu.
    const rain = [7, 10, 21, 47, 87, 103, 231, 224, 132, 39, 17, 5];
    const chengdu = seasonsFor({ countryCode: "CN", lat: 30.67, lng: 104.02 }, null)!;
    const stay = (from: string, to: string) => {
      const answer = ask(chengdu, from, to, rain);
      return answer?.state === "wettest" && answer.stay;
    };
    expect(stay("2027-07-10", "2027-08-02")).toBe("all");
    expect(stay("2027-06-28", "2027-07-05")).toBe("part");
    expect(stay("2027-01-05", "2027-01-09")).toBe("none");
  });
  it("doesn't call a desert's rain spread out", () => {
    // Riyadh.
    const rain = [15, 8, 25, 35, 5, 0, 0, 0, 0, 1, 13, 20];
    const riyadh = seasonsFor({ countryCode: "SA", lat: 24.71, lng: 46.68 }, { rain })!;
    expect(ask(riyadh, "2027-01-05", "2027-01-09", rain)).toEqual({ state: "always-dry" });
    // Murun gets little in a year, but nearly all of it in summer.
    const summer = [1, 1, 2, 6, 14, 45, 73, 52, 16, 5, 3, 2];
    const murun = seasonsFor({ countryCode: "MN", lat: 49.64, lng: 100.17 }, { rain: summer })!;
    expect(ask(murun, "2027-07-05", "2027-07-12", summer)).toMatchObject({
      state: "wettest",
      stay: "all",
    });
  });
  it("says rain or dry all year as it is", () => {
    const place = (kind: "always-wet" | "always-dry"): PlaceSeasons => ({
      seasons: [{ kind, name: "x", from: "01-01" }],
      rains: [],
      storms: [],
      basis: { kind: "rain" },
    });
    expect(ask(place("always-wet"), "2027-01-05", "2027-01-09")).toEqual({ state: "always-wet" });
    expect(ask(place("always-dry"), "2027-01-05", "2027-01-09")).toEqual({ state: "always-dry" });
  });
});

describe("seasonsFor", () => {
  it("says where the seasons come from", () => {
    expect(official(TOKYO).basis).toMatchObject({ kind: "official" });
    expect(seasonsFor({ countryCode: "FR", lat: 48.86, lng: 2.35 }, null)?.basis.kind).toBe(
      "calendar",
    );
    const lagos = { countryCode: "NG", lat: 6.45, lng: 3.39 };
    expect(seasonsFor(lagos, null)).toBeNull();
    expect(seasonsFor(lagos, { rain: flat })?.basis.kind).toBe("rain");
  });
  it("reads tropical Hainan's own rain rather than the mainland's dates", () => {
    const sanya = { countryCode: "CN", lat: 18.25, lng: 109.51 };
    const rain = [8, 13, 19, 43, 142, 198, 193, 222, 251, 234, 58, 11];
    expect(seasonsFor(sanya, null)).toBeNull();
    const place = seasonsFor(sanya, { rain })!;
    expect(place.basis.kind).toBe("rain");
    expect(place.seasons.map((s) => `${s.kind} ${s.from}`)).toEqual(["rainy 05-01", "dry 11-01"]);
    expect(place.storms.map((s) => s.name)).toEqual(["Typhoon season"]);
  });
});

describe("usual figures", () => {
  it("lists each month of the stay with its days", () => {
    const list = (n: number) => Array.from({ length: 12 }, (_, i) => n + i);
    const normals = {
      high: list(20),
      low: list(10),
      rain: list(100),
      rainDays: list(1),
      source: { kind: "estimate" as const, years: "2016-2025" },
    };
    expect(usualMonths(normals, "2026-12-30", "2027-01-03")).toEqual([
      { month: 11, days: 2, high: 31, low: 21, rain: 111, rainDays: 12 },
      { month: 0, days: 3, high: 20, low: 10, rain: 100, rainDays: 1 },
    ]);
  });
  it("ranks the wettest and driest months", () => {
    const rain = [7, 10, 21, 47, 87, 103, 231, 224, 132, 39, 17, 5];
    expect(rainExtremes(rain, "wettest")).toEqual([6, 7, 8]);
    expect(rainExtremes(rain, "driest")).toEqual([11, 0, 1]);
  });
});
