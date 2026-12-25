/**
 * What to bring, worked out from the weather shown on the card: the live forecast where there is
 * one, otherwise the usual figures for the dates. Every suggestion says which number it's from.
 */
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

export function packingFor(input: PackingInput): PackingItem[] {
  const { forecast, covered, rainy, storms } = input;
  const months = covered ? [] : input.months;
  const highs = [...forecast.map((d) => d.high), ...months.map((m) => m.high)];
  const lows = [...forecast.map((d) => d.low), ...months.map((m) => m.low)];
  if (!highs.length) return [];
  // Rounded, so the advice agrees with the numbers on the card.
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

  const snow = forecast.some((d) => d.sky === "snow" || d.sky === "sleet");
  if (snow) add("Clothing", "Waterproof shoes with good grip", "Snow is forecast");
  else if (coldest < 0) add("Clothing", "Shoes with good grip", "Paths can be icy below 0°");

  // Rainy days: counted from the forecast, else from the usual share of days.
  const wetForecast = forecast.filter((d) => (d.chance ?? 0) >= 50 || d.wet >= 3).length;
  const shares = months.flatMap((m) =>
    m.rainDays === null ? [] : [m.rainDays / daysInMonth(m.month)],
  );
  // A few days of forecast say little about a longer stay, but everything about their own.
  if (covered || forecast.length >= 3) shares.push(wetForecast / forecast.length);
  const share = shares.length ? Math.max(...shares) : null;
  const inRains =
    !covered &&
    (rainy?.state === "yes" || rainy?.state === "partly" || rainy?.state === "always-wet");
  const water = coldest <= 0 ? "Rain or snow" : "Rain";
  const ofDays = (n: number, all: number) => `${n} of ${all} day${all === 1 ? "" : "s"}`;
  const tenth = Math.max(1, Math.round((share ?? 0) * 10));
  const why = covered
    ? `${water} is likely on ${ofDays(wetForecast, forecast.length)}`
    : inRains
      ? rainy?.state === "always-wet"
        ? "It rains here all year"
        : "Your dates are in the rainy season"
      : share !== null
        ? `${water} on about ${tenth} day${tenth === 1 ? "" : "s"} in 10`
        : null;
  const often = inRains || (share !== null && share >= 0.4);
  // Too cold for rain: an umbrella is little use in snow.
  if (warmest <= 2 && why && (often || (share !== null && share >= 0.12))) {
    add("Clothing", "Waterproof outer layer", why);
  } else if (often) {
    add("Clothing", "Umbrella and a light raincoat", why!);
    if (coldest >= 8) add("Clothing", "Shoes that dry quickly", "Streets stay wet after rain");
  } else if (wetForecast > 0 || (share !== null && share >= 0.12)) {
    add(
      "Clothing",
      "Small umbrella",
      covered || share === null
        ? `${water} is likely on ${ofDays(wetForecast, forecast.length)}`
        : why!,
    );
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
