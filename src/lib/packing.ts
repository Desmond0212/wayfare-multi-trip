/**
 * What to bring, worked out from the same weather as the card on the trip's home: the live forecast
 * where there is one, otherwise the usual figures for the dates. Every suggestion says which number
 * it's from.
 */
import { monthName } from "@/lib/calendar";
import { daysInMonth } from "@/lib/climate";
import type { RainyAnswer, UsualMonth } from "@/lib/seasons";
import type { ForecastDay } from "@/lib/weather";

export interface PackingItem {
  label: string;
  why: string;
  /** A checklist category. */
  category: "Clothing" | "Health" | "To do";
}

export interface PackingInput {
  /** Forecast days within the stay. */
  forecast: ForecastDay[];
  /** The forecast covers every day that's left of the stay. */
  covered: boolean;
  /** Usual weather for the stay's months; empty when unknown. */
  months: UsualMonth[];
  rainy: RainyAnswer | null;
  /** "Typhoon season", when the stay is in one. */
  storms: string | null;
}

const degrees = (value: number) => `${Math.round(value)}°`;

/** A month with less rain than this (mm) needs no rain gear, even in the season called rainy. */
const LITTLE_RAIN = 30;
/** For cities whose averages don't count rainy days: a rainy day brings about this many mm. */
const MM_PER_RAINY_DAY = 10;

export function packingFor(input: PackingInput): PackingItem[] {
  const { forecast, covered, rainy, storms } = input;
  const months = covered ? [] : input.months;
  const highs = [...forecast.map((d) => d.high), ...months.map((m) => m.high)];
  const lows = [...forecast.map((d) => d.low), ...months.map((m) => m.low)];
  if (!highs.length) return [];
  // Rounded, so the advice agrees with the numbers on the weather card.
  const warmest = Math.round(Math.max(...highs));
  const coldest = Math.round(Math.min(...lows));
  const items: PackingItem[] = [];
  const add = (category: PackingItem["category"], label: string, why: string) =>
    items.push({ category, label, why });

  if (warmest >= 26) add("Clothing", "Light, breathable clothes", `Days reach ${degrees(warmest)}`);
  const nights = `It drops to ${degrees(coldest)}`;
  if (coldest < 0) add("Clothing", "Winter coat, thermal layers, hat and gloves", nights);
  else if (coldest < 8) add("Clothing", "Warm coat, sweater and scarf", nights);
  else if (coldest < 15) add("Clothing", "Jacket and a sweater", nights);
  else if (coldest < 20) add("Clothing", "Thin sweater or light jacket", nights);
  if (warmest - coldest >= 15 && coldest < 18)
    add(
      "Clothing",
      "Layers you can take off",
      `From ${degrees(coldest)} at the coldest to ${degrees(warmest)} at the warmest`,
    );

  const falling = (["snow", "sleet"] as const).find((sky) => forecast.some((d) => d.sky === sky));
  if (falling)
    add(
      "Clothing",
      "Waterproof shoes with good grip",
      `${falling === "snow" ? "Snow" : "Freezing rain"} is forecast`,
    );
  else if (coldest < 0) add("Clothing", "Shoes with good grip", "Paths can be icy below 0°");

  // Rainy days: the share of the forecast's days, and of the wettest month's usual days.
  const wetDays = forecast.filter((d) => (d.chance ?? 0) >= 50 || d.wet >= 3).length;
  // A day or two of forecast says little about a longer stay, but everything about its own days.
  const ahead = covered || forecast.length >= 3 ? wetDays / forecast.length : 0;
  const usual = months
    .map((m) => ({ ...m, share: (m.rainDays ?? m.rain / MM_PER_RAINY_DAY) / daysInMonth(m.month) }))
    .reduce<{ share: number; rain: number; rainDays: number | null; month: number } | null>(
      (most, m) => (most && most.share >= m.share ? most : m),
      null,
    );
  const usually = usual?.share ?? 0;
  const enough = !months.length || months.some((m) => m.rain >= LITTLE_RAIN);
  const season = covered || !enough ? null : rainy?.state;
  const inRains = season === "yes" || season === "partly" || season === "always-wet";
  const often =
    inRains || season === "still-wet" || ahead >= 0.4 || (usually >= 0.4 && enough && !covered);
  if (often || wetDays > 0 || usually >= 0.12) {
    const water = coldest <= 0 ? "Rain or snow" : "Rain";
    const tenth = Math.min(10, Math.max(1, Math.round(usually * 10)));
    const all = forecast.length;
    const why = covered
      ? `${water} is likely on ${wetDays} of ${all} day${all === 1 ? "" : "s"}`
      : season === "always-wet"
        ? "It rains here all year"
        : season === "yes"
          ? "Your dates are in the rainy season"
          : season === "partly"
            ? "Part of your stay is in the rainy season"
            : !usual || ahead > usually || (wetDays > 0 && usually < 0.12)
              ? `${water} is likely on ${all === 1 ? "the one day" : `${wetDays} of the ${all} days`} forecast so far`
              : usual.rainDays === null
                ? `${Math.round(usual.rain)} mm of ${water.toLowerCase()} is usual in ${monthName(usual.month)}`
                : `${water} on about ${tenth} day${tenth === 1 ? "" : "s"} in 10`;
    // Too cold for rain: an umbrella is little use in snow.
    if (warmest <= 2) add("Clothing", "Waterproof outer layer", why);
    else if (often) {
      add("Clothing", "Umbrella and a light raincoat", why);
      if (coldest >= 8) add("Clothing", "Shoes that dry quickly", "Streets stay wet after rain");
    } else add("Clothing", "Small umbrella", why);
  }

  const uv = Math.max(0, ...forecast.map((d) => d.uv ?? 0));
  // From 6 the WHO calls the UV index high.
  if (uv >= 6) add("Health", "Sunscreen, hat and sunglasses", `UV index up to ${Math.round(uv)}`);
  else if (!covered && warmest >= 28)
    add("Health", "Sunscreen, hat and sunglasses", "Strong sun on hot days");
  const feels = Math.max(-99, ...forecast.map((d) => d.feelsHigh ?? -99));
  if (feels >= 36) add("Health", "Refillable water bottle", `It can feel like ${degrees(feels)}`);
  else if (warmest >= 33)
    add("Health", "Refillable water bottle", `Days reach ${degrees(warmest)}`);

  if (storms)
    add("To do", "Check storm warnings before flights and boats", `Your dates are in ${storms}`);
  return items;
}

export interface TripPackingItem {
  label: string;
  category: PackingItem["category"];
  /** Why, and in which places. */
  reasons: { why: string; places: string[] }[];
}
const ORDER: PackingItem["category"][] = ["Clothing", "Health", "To do"];
/** What makes something else unnecessary. The warmest first: a coat that's left out covers nothing. */
const COVERS: Record<string, string[]> = {
  "Winter coat, thermal layers, hat and gloves": ["Warm coat, sweater and scarf"],
  "Warm coat, sweater and scarf": ["Jacket and a sweater", "Thin sweater or light jacket"],
  "Jacket and a sweater": ["Thin sweater or light jacket"],
  "Umbrella and a light raincoat": ["Small umbrella"],
  "Waterproof shoes with good grip": ["Shoes with good grip"],
};

/** One list for the whole trip: people pack once, however many places they go to. */
export function packingForTrip(places: { name: string; items: PackingItem[] }[]) {
  const all = new Map<string, TripPackingItem>();
  for (const { name, items } of places)
    for (const { label, category, why } of items) {
      const item = all.get(label) ?? { label, category, reasons: [] };
      all.set(label, item);
      const same = item.reasons.find((r) => r.why === why);
      if (!same) item.reasons.push({ why, places: [name] });
      else if (!same.places.includes(name)) same.places.push(name);
    }
  for (const [one, others] of Object.entries(COVERS))
    if (all.has(one)) for (const other of others) all.delete(other);
  return [...all.values()].sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
}
