/**
 * What the weather is usually like in a city, month by month. The figures are the official
 * long-term averages national weather services publish through the WMO's World Weather
 * Information Service (public/climate, built by scripts/build-climate.mjs), shown unchanged.
 *
 * A place too far from such a city, or much higher or lower than it, gets an estimate from ten
 * years of modelled weather (Open-Meteo's archive) instead, and the screen says so.
 */
import { distanceKm } from "@/lib/places";
import { readSaved, writeSaved } from "@/lib/saved";
import { askInTime, askOpenMeteo, spotKey } from "@/lib/weather";

export const CLIMATE_URL = "https://worldweather.wmo.int/";

const CACHE_PREFIX = "wayfare:climate:";
const KEEP_FOR = 30 * 86_400_000;
/** Averages hold across a city and its surroundings, not across a mountain. */
const NEAR_KM = 40;
const NEAR_HEIGHT = 250;
/** Without the place's height, only a station in the same town will do. */
const SAME_TOWN_KM = 12;
const MODEL_YEARS = 10;

export interface ClimateCity {
  /** Its number at the WMO's service; `url` instead for a city from elsewhere. */
  id?: number;
  url?: string;
  name: string;
  lat: number;
  lng: number;
  elevation: number | null;
  /** "1991-2020", when the service says. */
  years: string | null;
  high: number[];
  low: number[];
  rain: number[];
  rainDays: number[] | null;
}

interface Licence {
  name: string;
  url: string;
}

export interface ClimateFile {
  /** `licence` when the service wants it named wherever its figures show. */
  service: { name: string; licence?: Licence };
  cities: ClimateCity[];
}

/** Twelve monthly figures each, January first. */
export interface Normals {
  high: number[];
  low: number[];
  /** mm in the month. */
  rain: number[];
  /** Days with rain in the month, when known. */
  rainDays: number[] | null;
  source:
    | {
        kind: "official";
        city: string;
        service: string;
        /** The city's page at the WMO, or the table its figures come from. */
        url: string;
        wmo: boolean;
        licence: Licence | null;
        years: string | null;
      }
    | { kind: "estimate"; years: string };
}

export function nearestCity(
  cities: ClimateCity[],
  spot: { lat: number; lng: number },
  elevation: number | null,
): ClimateCity | null {
  let best: ClimateCity | null = null;
  let bestKm = Infinity;
  for (const city of cities) {
    const km = distanceKm(spot, city);
    if (km >= bestKm) continue;
    const heightKnown = elevation !== null && city.elevation !== null;
    const alike = heightKnown
      ? km <= NEAR_KM && Math.abs(elevation - city.elevation!) <= NEAR_HEIGHT
      : km <= SAME_TOWN_KM;
    if (alike) {
      best = city;
      bestKm = km;
    }
  }
  return best;
}

/**
 * Models drizzle far more often than it really rains, most of all in the tropics. Counting only
 * days above these amounts came within about 1.6 days a month of official counts in 13 cities.
 */
const wetDayFrom = (lat: number) => (Math.abs(lat) < 23.5 ? 6 : 2);

interface ArchiveAnswer {
  daily?: {
    time?: string[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    precipitation_sum?: (number | null)[];
  };
}

/** Monthly averages from daily history, or null when a month is missing. */
export function monthlyFromDaily(
  answer: ArchiveAnswer,
  lat: number,
): Omit<Normals, "source"> | null {
  const daily = answer.daily;
  if (!daily?.time) return null;
  const months = Array.from({ length: 12 }, () => ({ days: 0, high: 0, low: 0, rain: 0, wet: 0 }));
  const from = wetDayFrom(lat);
  daily.time.forEach((date, i) => {
    const high = daily.temperature_2m_max?.[i];
    const low = daily.temperature_2m_min?.[i];
    const rain = daily.precipitation_sum?.[i];
    const month = months[Number(date.slice(5, 7)) - 1];
    if (typeof high !== "number" || typeof low !== "number" || typeof rain !== "number" || !month)
      return;
    month.days += 1;
    month.high += high;
    month.low += low;
    month.rain += rain;
    if (rain >= from) month.wet += 1;
  });
  if (months.some((m) => m.days < 28)) return null;
  const round = (value: number) => Math.round(value * 10) / 10;
  const perMonth = (value: number, days: number, i: number) =>
    round((value / days) * daysInMonth(i));
  return {
    high: months.map((m) => round(m.high / m.days)),
    low: months.map((m) => round(m.low / m.days)),
    rain: months.map((m, i) => perMonth(m.rain, m.days, i)),
    rainDays: months.map((m, i) => perMonth(m.wet, m.days, i)),
  };
}

const LENGTHS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** `month` 0 = January. */
export function daysInMonth(month: number): number {
  return LENGTHS[month] ?? 30;
}

/** The copy on the device, if it's recent enough. */
export function savedNormals(lat: number, lng: number, now = Date.now()): Normals | null {
  try {
    const raw = readSaved(CACHE_PREFIX + spotKey(lat, lng));
    const saved = raw ? (JSON.parse(raw) as { at: number; normals: Normals }) : null;
    return saved && saved.normals.high.length === 12 && now - saved.at < KEEP_FOR
      ? saved.normals
      : null;
  } catch {
    return null;
  }
}

/** The country's official cities; null when it has none. Throws when it can't be reached. */
async function officialCities(countryCode: string): Promise<ClimateFile | null> {
  if (!/^[A-Z]{2}$/.test(countryCode)) return null;
  return askInTime(`/climate/${countryCode}.json`, 10, async (response) => {
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(String(response.status));
    // Hosting can answer for a missing file with a page instead of a 404.
    if (!response.headers.get("content-type")?.includes("json")) return null;
    return (await response.json()) as ClimateFile;
  });
}

async function estimate(lat: number, lng: number, now: Date): Promise<Normals | null> {
  const last = now.getUTCFullYear() - 1;
  const first = last - MODEL_YEARS + 1;
  const [y, x] = spotKey(lat, lng).split(",");
  const answer = await askOpenMeteo(
    `https://archive-api.open-meteo.com/v1/archive?latitude=${y}&longitude=${x}` +
      `&start_date=${first}-01-01&end_date=${last}-12-31` +
      "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto",
    30,
    true,
  );
  const months = monthlyFromDaily(answer as ArchiveAnswer, lat);
  return months && { ...months, source: { kind: "estimate", years: `${first}-${last}` } };
}

const running = new Map<string, Promise<Normals | null>>();

/** Usual weather for a spot, kept on the device for a month. Null when it can't be had. */
export function getNormals(
  spot: { countryCode: string; lat: number; lng: number },
  elevation: number | null,
  now = new Date(),
): Promise<Normals | null> {
  const key = spotKey(spot.lat, spot.lng);
  const saved = savedNormals(spot.lat, spot.lng, now.getTime());
  if (saved) return Promise.resolve(saved);
  const already = running.get(key);
  if (already) return already;
  const job = (async () => {
    try {
      const file = await officialCities(spot.countryCode);
      const city = file && nearestCity(file.cities, spot, elevation);
      const normals: Normals | null =
        file && city
          ? {
              high: city.high,
              low: city.low,
              rain: city.rain,
              rainDays: city.rainDays,
              source: {
                kind: "official",
                city: city.name,
                service: file.service.name,
                url: city.url ?? `${CLIMATE_URL}en/city.html?cityId=${city.id}`,
                wmo: !city.url,
                licence: file.service.licence ?? null,
                years: city.years,
              },
            }
          : await estimate(spot.lat, spot.lng, now);
      // Without the height it may be the wrong city, or a nearby one may have been passed over, so
      // look again next time.
      if (normals && elevation !== null)
        writeSaved(CACHE_PREFIX + key, JSON.stringify({ at: now.getTime(), normals }));
      return normals;
    } catch {
      return null;
    } finally {
      running.delete(key);
    }
  })();
  running.set(key, job);
  return job;
}
