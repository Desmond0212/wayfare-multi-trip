import type { Day, Stop } from "@/lib/model";

/** Today's date on this device as YYYY-MM-DD. */
export function localToday(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dayNumber(iso: string): number {
  return Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
}

/** "82 days to go", "Tomorrow", "Day 2 of 8", "Trip ended", or null when there are no dates. */
export function countdown(
  startDate: string | null,
  endDate: string | null,
  today: string,
): string | null {
  if (!startDate) return null;
  const start = dayNumber(startDate);
  const end = endDate ? Math.max(dayNumber(endDate), start) : start;
  const now = dayNumber(today);
  if (now < start) {
    const left = start - now;
    return left === 1 ? "Tomorrow" : `${left} days to go`;
  }
  if (now > end) return "Trip ended";
  return `Day ${now - start + 1} of ${end - start + 1}`;
}

/**
 * The next thing to do: the first stop not yet done on today's day; before the trip (or on a day
 * without a plan) the first open stop of the next planned day. Undated days count in order.
 */
export function nextUp(days: Day[], stops: Stop[], today: string): { day: Day; stop: Stop } | null {
  const upcoming = days.filter((d) => !d.date || d.date >= today);
  for (const day of upcoming) {
    const stop = stops.find((s) => s.dayId === day.id && !s.done);
    if (stop) return { day, stop };
  }
  return null;
}

export function timeDifferenceText(hours: number | null): string | null {
  if (hours === null) return null;
  if (hours === 0) return "Same time as you";
  const abs = Math.abs(hours);
  const text = Number.isInteger(abs)
    ? `${abs} h`
    : `${Math.floor(abs)} h ${Math.round((abs % 1) * 60)} min`;
  return hours > 0 ? `${text} ahead of you` : `${text} behind you`;
}
