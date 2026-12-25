/** Made-up weather for tests: two cities with their averages, and the service's answer. */
import type { Destination } from "@/lib/model";
import { destination } from "@/test/plan-fixtures";

export const at = (
  id: string,
  code: string,
  city: string,
  lat: number,
  lng: number,
  position = 0,
) => ({ ...destination(id, code, city), lat, lng, position }) satisfies Destination;
export const TOKYO = at("dest-1", "JP", "Tokyo", 35.68, 139.76);
export const HANOI = at("dest-2", "VN", "Hanoi", 21.03, 105.85, 1);

export const twelve = (value: number) => Array<number>(12).fill(value);
export const averages = {
  service: { name: "Official Weather Service" },
  cities: [TOKYO, HANOI].map((d, i) => ({
    id: i + 1,
    name: d.city,
    lat: d.lat,
    lng: d.lng,
    elevation: 10,
    years: "1991-2020",
    high: [10, 11, 14, 19, 24, 26, 30, 31, 28, 22, 17, 12],
    low: [1, 2, 5, 10, 15, 19, 23, 24, 21, 15, 9, 4],
    rain: [60, 57, 116, 134, 140, 168, 156, 155, 225, 235, 96, 58],
    rainDays: twelve(9.3),
  })),
};

/** The service's answer for 16 days from `today`. */
export function forecast(today: string, timezone = "Asia/Tokyo") {
  const start = Date.parse(`${today}T00:00:00Z`);
  const fill = (value: number) => Array<number>(16).fill(value);
  return {
    elevation: 40,
    timezone,
    current: { temperature_2m: 11.4, apparent_temperature: 8.9, weather_code: 2, is_day: 1 },
    daily: {
      time: fill(0).map((_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10)),
      weather_code: [63, ...fill(0).slice(1)],
      temperature_2m_max: fill(14.6),
      temperature_2m_min: fill(5.2),
      precipitation_sum: [8, ...fill(0).slice(1)],
      precipitation_probability_max: [90, ...fill(5).slice(1)],
      cloud_cover_mean: fill(20),
      uv_index_max: fill(5),
    },
  };
}
