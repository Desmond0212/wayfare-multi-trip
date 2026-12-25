/**
 * Live weather for a trip's cities, from Open-Meteo (free for apps without ads, no key; its
 * licence asks for a visible "Weather data by Open-Meteo.com" link). It blends national weather
 * services' models and reaches 16 days ahead, today included. Nothing further out is ever shown
 * as a forecast; `climate.ts` has what's usual instead.
 *
 * Checked in December 2026 against airport readings in 20 cities: daily highs were within about
 * 1° in most, and up to 2° too low in a few tropical ones. By days ahead, the average miss grew
 * from 0.7° (tomorrow) to 1.8° (a week), hence FIRM_DAYS.
 */
import { addDays } from "@/lib/calendar";
import type { Day, Destination } from "@/lib/model";

export const WEATHER_URL = "https://open-meteo.com/";
export const FORECAST_DAYS = 16;
/** Today and the next six days. After that, forecasts are right too rarely to plan around. */
export const FIRM_DAYS = 7;

const CACHE_PREFIX = "wayfare:weather:";
const HOUR = 3_600_000;
/** Models update every few hours; asking more often than hourly gains nothing. */
const FRESH_FOR = HOUR;
/** Offline, an older copy is shown (with its age) up to this long, then not at all. */
const KEEP_FOR = 48 * HOUR;

export type Sky =
  | "clear"
  | "partly"
  | "cloudy"
  | "fog"
  | "drizzle"
  | "rain"
  | "showers"
  | "thunder"
  | "sleet"
  | "snow";

const SKY_LABELS: Record<Sky, string> = {
  clear: "Clear",
  partly: "Partly cloudy",
  cloudy: "Cloudy",
  fog: "Fog",
  drizzle: "Light rain",
  rain: "Rain",
  showers: "Showers",
  thunder: "Thunderstorms",
  sleet: "Freezing rain",
  snow: "Snow",
};

export function skyLabel(sky: Sky, day = true): string {
  return sky === "clear" && day ? "Sunny" : SKY_LABELS[sky];
}

export interface ForecastDay {
  /** The city's own date, YYYY-MM-DD. */
  date: string;
  sky: Sky;
  high: number;
  low: number;
  /** What the hottest and coldest hours feel like, with wind and humidity. */
  feelsHigh: number | null;
  feelsLow: number | null;
  /** Chance of any rain or snow, 0-100. */
  chance: number | null;
  /** Rain and melted snow, mm. */
  wet: number;
  uv: number | null;
}

export interface Forecast {
  fetchedAt: number;
  timeZone: string;
  /** Metres above the sea at the city's pin. */
  elevation: number | null;
  now: { temperature: number; feels: number | null; sky: Sky; day: boolean } | null;
  days: ForecastDay[];
}

/** WMO weather codes, as Open-Meteo gives them. */
export function skyFromCode(code: number): Sky {
  if (code <= 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code === 56 || code === 57 || code === 66 || code === 67) return "sleet";
  if (code >= 51 && code <= 55) return "drizzle";
  if (code >= 61 && code <= 65) return "rain";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 80 && code <= 82) return "showers";
  if (code >= 95) return "thunder";
  return "cloudy";
}

const WET: ReadonlySet<Sky> = new Set(["drizzle", "rain", "showers", "thunder", "sleet", "snow"]);

/**
 * One picture for a whole day. The service reports a day's worst hour, so a few drops at 3 am
 * would show as a rainy day: rain counts only when it's likely or adds up. Otherwise the picture
 * is how much of the sky is covered.
 */
export function daySky(
  code: number,
  chance: number | null,
  wet: number,
  cloud: number | null,
): Sky {
  const worst = skyFromCode(code);
  const isWet = WET.has(worst);
  if (isWet && (chance === null ? wet >= 1 : chance >= 50 || (chance >= 30 && wet >= 1)))
    return worst;
  if (!isWet && worst !== "fog") return worst;
  if (cloud === null) return isWet ? "cloudy" : worst;
  return cloud < 25 ? "clear" : cloud < 70 ? "partly" : "cloudy";
}

interface ForecastAnswer {
  elevation?: number;
  timezone?: string;
  current?: Record<string, number | string | null>;
  daily?: { time?: string[] } & Record<string, (number | string | null)[] | undefined>;
}

const DAILY = [
  "weather_code",
  "temperature_2m_max",
  "temperature_2m_min",
  "apparent_temperature_max",
  "apparent_temperature_min",
  "precipitation_sum",
  "precipitation_probability_max",
  "cloud_cover_mean",
  "uv_index_max",
] as const;
const CURRENT = ["temperature_2m", "apparent_temperature", "weather_code", "is_day"] as const;

const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

export function parseForecast(answer: ForecastAnswer, fetchedAt: number): Forecast | null {
  const dates = answer.daily?.time;
  if (!Array.isArray(dates)) return null;
  const column = (key: (typeof DAILY)[number], i: number) => num(answer.daily?.[key]?.[i]);
  const days: ForecastDay[] = [];
  dates.forEach((date, i) => {
    const high = column("temperature_2m_max", i);
    const low = column("temperature_2m_min", i);
    const code = column("weather_code", i);
    // The last day can come back empty; a day without its basics isn't a forecast.
    if (high === null || low === null || code === null) return;
    const chance = column("precipitation_probability_max", i);
    const wet = column("precipitation_sum", i) ?? 0;
    days.push({
      date,
      sky: daySky(code, chance, wet, column("cloud_cover_mean", i)),
      high,
      low,
      feelsHigh: column("apparent_temperature_max", i),
      feelsLow: column("apparent_temperature_min", i),
      chance,
      wet,
      uv: column("uv_index_max", i),
    });
  });
  if (!days.length) return null;
  const temperature = num(answer.current?.["temperature_2m"]);
  const code = num(answer.current?.["weather_code"]);
  return {
    fetchedAt,
    timeZone: typeof answer.timezone === "string" ? answer.timezone : "UTC",
    elevation: num(answer.elevation),
    now:
      temperature === null || code === null
        ? null
        : {
            temperature,
            feels: num(answer.current?.["apparent_temperature"]),
            sky: skyFromCode(code),
            day: answer.current?.["is_day"] !== 0,
          },
    days,
  };
}

/** About a kilometre: enough for a city, and all the service is told. */
export function spotKey(lat: number, lng: number): string {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

function readCache(key: string): Forecast | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CACHE_PREFIX + key);
    const saved = raw ? (JSON.parse(raw) as Forecast) : null;
    return saved && Array.isArray(saved.days) && typeof saved.fetchedAt === "number" ? saved : null;
  } catch {
    return null;
  }
}

/** Saves the copy and drops ones too old to show, so cities of past trips don't pile up. */
function writeCache(key: string, forecast: Forecast) {
  if (typeof window === "undefined") return;
  try {
    const store = window.localStorage;
    for (const old of Object.keys(store)) {
      if (!old.startsWith(CACHE_PREFIX)) continue;
      const saved = readCache(old.slice(CACHE_PREFIX.length));
      if (!saved || forecast.fetchedAt - saved.fetchedAt > KEEP_FOR) store.removeItem(old);
    }
    store.setItem(CACHE_PREFIX + key, JSON.stringify(forecast));
  } catch {
    // storage full or blocked
  }
}

const running = new Map<string, Promise<Forecast | null>>();

/**
 * The newest forecast for a spot: from the device when under an hour old, else from the service.
 * If the service can't be reached, a copy up to two days old (its `fetchedAt` says so), or null.
 */
export function getForecast(
  lat: number,
  lng: number,
  { now = Date.now(), force = false }: { now?: number; force?: boolean } = {},
): Promise<Forecast | null> {
  const key = spotKey(lat, lng);
  const saved = readCache(key);
  const age = saved ? now - saved.fetchedAt : Infinity;
  if (saved && !force && age >= 0 && age < FRESH_FOR) return Promise.resolve(saved);
  const already = running.get(key);
  if (already) return already;
  const [y, x] = key.split(",");
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${y}&longitude=${x}` +
    `&current=${CURRENT.join()}&daily=${DAILY.join()}` +
    `&timezone=auto&forecast_days=${FORECAST_DAYS}`;
  const job = (async () => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      const forecast = parseForecast((await response.json()) as ForecastAnswer, now);
      if (!forecast) throw new Error("bad response");
      writeCache(key, forecast);
      return forecast;
    } catch {
      return saved && age >= 0 && age < KEEP_FOR ? saved : null;
    } finally {
      running.delete(key);
    }
  })();
  running.set(key, job);
  return job;
}

/** Today's date in the city. */
export function dateIn(timeZone: string, now = new Date()): string {
  try {
    // Swedish dates are written YYYY-MM-DD.
    return new Intl.DateTimeFormat("sv-SE", { timeZone }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** The forecast's days within a stay, from the city's today on. */
export function forecastFor(
  forecast: Forecast,
  from: string,
  to: string,
  cityToday: string,
): (ForecastDay & { rough: boolean })[] {
  const firmUntil = addDays(dateIn(forecast.timeZone, new Date(forecast.fetchedAt)), FIRM_DAYS - 1);
  return forecast.days
    .filter((d) => d.date >= from && d.date <= to && d.date >= cityToday)
    .map((d) => ({ ...d, rough: d.date > firmUntil }));
}

export interface PlaceStay {
  destination: Destination;
  from: string;
  to: string;
  /** No day is linked to this place yet, so its dates are the whole trip's. */
  wholeTrip: boolean;
}

/**
 * When the trip is in each place, in date order. Days linked to a place set its dates; days in
 * between without a place stay with the one before. A place visited twice has two stays.
 */
export function placeStays(
  trip: { startDate: string | null; endDate: string | null } | null,
  destinations: Destination[],
  days: Pick<Day, "date" | "destinationId">[],
): PlaceStay[] {
  const ordered = [...destinations].sort((a, b) => a.position - b.position);
  const byId = new Map(ordered.map((d) => [d.id, d]));
  const dated = days
    .filter((d): d is typeof d & { date: string } => d.date !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const start = trip?.startDate ?? dated[0]?.date;
  if (!start) return [];
  const end = [trip?.endDate, dated.at(-1)?.date, start].reduce<string>(
    (last, d) => (d && d > last ? d : last),
    start,
  );
  const only = ordered.length === 1 ? ordered[0] : undefined;
  if (only) return [{ destination: only, from: start, to: end, wholeTrip: false }];

  const stays: PlaceStay[] = [];
  for (const day of dated) {
    const destination = day.destinationId ? byId.get(day.destinationId) : undefined;
    if (!destination) continue;
    const last = stays.at(-1);
    if (last?.destination.id === destination.id) last.to = day.date;
    else stays.push({ destination, from: day.date, to: day.date, wholeTrip: false });
  }
  for (const destination of ordered)
    if (!stays.some((s) => s.destination.id === destination.id))
      stays.push({ destination, from: start, to: end, wholeTrip: true });
  return stays;
}
