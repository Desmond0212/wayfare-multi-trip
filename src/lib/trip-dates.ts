import { addDays, daysInRange } from "@/lib/calendar";
import { isIsoDate, type Day } from "@/lib/model";

/**
 * New dates for the trip's days when its first day moves from `oldStart` to `newStart`:
 * every dated day shifts by the same number of days, so Day 1 stays the first day.
 */
export function shiftedDayDates(
  days: Pick<Day, "id" | "date">[],
  oldStart: string | null,
  newStart: string | null,
): { id: string; date: string }[] {
  if (!oldStart || !newStart || !isIsoDate(oldStart) || !isIsoDate(newStart)) return [];
  const shift = daysInRange(oldStart, newStart) - 1;
  if (shift === 0) return [];
  return days
    .filter((d): d is { id: string; date: string } => !!d.date && isIsoDate(d.date))
    .map((d) => ({ id: d.id, date: addDays(d.date, shift) }));
}
