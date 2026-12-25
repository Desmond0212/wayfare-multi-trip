import { describe, expect, it } from "vitest";
import { packingFor, type PackingInput } from "@/lib/packing";
import type { UsualMonth } from "@/lib/seasons";
import type { ForecastDay } from "@/lib/weather";

const day = (extra: Partial<ForecastDay> = {}): ForecastDay => ({
  date: "2027-03-12",
  sky: "partly",
  high: 22,
  low: 20,
  feelsHigh: null,
  feelsLow: null,
  chance: 0,
  wet: 0,
  uv: null,
  ...extra,
});
const month = (extra: Partial<UsualMonth> = {}): UsualMonth => ({
  month: 2,
  days: 8,
  high: 22,
  low: 20,
  rain: 0,
  rainDays: 0,
  ...extra,
});
const spell = { name: "Rainy season", from: "05-01", to: "10-31" };
const pack = (extra: Partial<PackingInput>) =>
  packingFor({
    forecast: [],
    covered: false,
    months: [],
    rainy: null,
    storms: null,
    ...extra,
  }).map((i) => `${i.label}: ${i.why}`);

describe("packingFor", () => {
  it("has no advice without numbers", () => {
    expect(pack({})).toEqual([]);
  });
  it("dresses for the coldest and warmest, as rounded on the card", () => {
    expect(pack({ months: [month({ high: 12.4, low: 7.6 })] })).toContain(
      "Jacket and a sweater: It drops to 8°",
    );
    expect(pack({ months: [month({ high: 12, low: 7.4 })] })).toContain(
      "Warm coat, sweater and scarf: It drops to 7°",
    );
    expect(pack({ months: [month({ high: -2, low: -9 })] })).toContain(
      "Winter coat, thermal layers, hat and gloves: It drops to -9°",
    );
    expect(pack({ months: [month({ high: 31, low: 24 })] })).toContain(
      "Light, breathable clothes: Days reach 31°",
    );
    expect(pack({ months: [month({ high: 27, low: 10 })] })).toContain(
      "Layers you can take off: From 10° at the coldest to 27° at the warmest",
    );
  });
  it("packs for the rainy season, and for rain where there's none", () => {
    const rains = pack({
      months: [month({ rainDays: 20 })],
      rainy: { state: "partly", spells: [spell] },
    });
    expect(rains).toContain("Umbrella and a light raincoat: Your dates are in the rainy season");
    expect(rains).toContain("Shoes that dry quickly: Streets stay wet after rain");
    expect(pack({ months: [month({ rainDays: 15 })], rainy: { state: "always-wet" } })).toContain(
      "Umbrella and a light raincoat: It rains here all year",
    );
    expect(pack({ months: [month({ rainDays: 15.5 })] })).toContain(
      "Umbrella and a light raincoat: Rain on about 5 days in 10",
    );
    expect(pack({ months: [month({ rainDays: 6 })] })).toContain(
      "Small umbrella: Rain on about 2 days in 10",
    );
    expect(pack({ months: [month({ rainDays: 1 })] }).join()).not.toContain("mbrella");
  });
  it("trusts a full forecast over the season", () => {
    const dry = [day(), day(), day(), day()];
    const rainy = { state: "yes" as const, spells: [spell] };
    const months = [month({ rainDays: 25, high: 35 })];
    expect(pack({ forecast: dry, covered: true, months, rainy })).toEqual([]);
    expect(
      pack({ forecast: [...dry, day({ chance: 80, wet: 9 })], covered: true, months, rainy }),
    ).toEqual(["Small umbrella: Rain is likely on 1 of 5 days"]);
    // Only part of the stay has a forecast: the season still counts.
    expect(pack({ forecast: dry, covered: false, months, rainy })).toContain(
      "Umbrella and a light raincoat: Your dates are in the rainy season",
    );
  });
  it("doesn't take one wet day of forecast for the whole of a long stay", () => {
    const wet = day({ chance: 95, wet: 40 });
    expect(pack({ forecast: [wet], months: [month({ rainDays: 1 })] })).toContain(
      "Small umbrella: Rain on about 1 day in 10",
    );
  });
  it("packs for real rain on a short stay, and for snow rather than rain in the cold", () => {
    const wet = day({ chance: 95, wet: 40 });
    expect(pack({ forecast: [wet, wet], covered: true })).toContain(
      "Umbrella and a light raincoat: Rain is likely on 2 of 2 days",
    );
    expect(pack({ forecast: [wet], covered: true })).toContain(
      "Umbrella and a light raincoat: Rain is likely on 1 of 1 day",
    );
    expect(pack({ months: [month({ rainDays: 4 })] })).toContain(
      "Small umbrella: Rain on about 1 day in 10",
    );
    const sapporo = pack({ months: [month({ high: 0.4, low: -6, rainDays: 16 })] });
    expect(sapporo).toContain("Waterproof outer layer: Rain or snow on about 5 days in 10");
    expect(sapporo.join()).not.toContain("mbrella");
  });
  it("adds snow, sun, heat and storm advice from the numbers", () => {
    expect(pack({ forecast: [day({ sky: "snow", high: 1, low: -4 })], covered: true })).toContain(
      "Waterproof shoes with good grip: Snow is forecast",
    );
    const hot = pack({
      forecast: [day({ high: 34, low: 27, uv: 11.2, feelsHigh: 41 })],
      covered: true,
      storms: "typhoon season",
    });
    expect(hot).toContain("Sunscreen, hat and sunglasses: UV index up to 11");
    expect(hot).toContain("Refillable water bottle: It can feel like 41°");
    expect(hot).toContain(
      "Check storm warnings before flights and boats: Your dates are in typhoon season",
    );
  });
});
