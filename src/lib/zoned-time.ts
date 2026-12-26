/** Clock times in the place a trip is in, whatever zone the phone is set to. */
import { essentialsFor, hoursBetween } from "@/lib/countries";
import type { Coordinates } from "@/lib/model";
import { savedForecast } from "@/lib/weather";

const HOUR = 3_600_000;

/** The moment it is `time` ("HH:MM") on `date` in `zone`. */
export function momentIn(zone: string, date: string, time: string): Date {
  const asUtc = new Date(`${date}T${time}:00Z`);
  const near = hoursBetween("UTC", zone, asUtc) ?? 0;
  const guess = new Date(asUtc.getTime() - near * HOUR);
  // The clocks may have changed between the two.
  const hours = hoursBetween("UTC", zone, guess) ?? near;
  return new Date(asUtc.getTime() - hours * HOUR);
}

/** "09:11" in `zone`. */
export function clockIn(zone: string, at: Date): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(at);
  } catch {
    return at.toISOString().slice(11, 16);
  }
}

/**
 * The time zone at a point. The weather service names a city's exactly; a country with one zone
 * has no other; elsewhere the longitude gives it within about an hour. That guess is enough to ask
 * for a typical day's trains, not to show anybody clock times.
 */
export function zoneAt(
  countryCode: string | undefined,
  city: Coordinates | null,
  at: Coordinates,
): { zone: string; guessed: boolean } {
  const known = city ? savedForecast(city.lat, city.lng)?.timeZone : undefined;
  if (known) return { zone: known, guessed: false };
  const essentials = countryCode ? essentialsFor(countryCode) : null;
  if (essentials && !essentials.multipleTimeZones)
    return { zone: essentials.timeZone, guessed: false };
  const hours = Math.round(at.lng / 15);
  // These names count the other way round: Etc/GMT-9 is nine hours ahead.
  const zone = hours === 0 ? "UTC" : `Etc/GMT${hours > 0 ? "-" : "+"}${Math.abs(hours)}`;
  return { zone, guessed: true };
}
