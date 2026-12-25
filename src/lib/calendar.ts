/** Date helpers for the calendar. Dates are plain YYYY-MM-DD strings, read as UTC days. */

export interface Month {
  year: number;
  /** 0 = January. */
  month: number;
}

export interface DateRange {
  start: string | null;
  end: string | null;
}

const MS_PER_DAY = 86_400_000;

function toUtc(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const date = toUtc(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

export function addMonths({ year, month }: Month, by: number): Month {
  const total = year * 12 + month + by;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

export function monthOf(iso: string): Month {
  const date = toUtc(iso);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

/** Today on this device, as YYYY-MM-DD in local time. */
export function todayIso(now = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

/** Number of days from `start` to `end`, counting both (a one-day trip is 1). */
export function daysInRange(start: string, end: string): number {
  return Math.round((toUtc(end).getTime() - toUtc(start).getTime()) / MS_PER_DAY) + 1;
}

/** The 6 weeks shown for a month, Monday first, including days from the months around it. */
export function monthGrid({ year, month }: Month): { date: string; inMonth: boolean }[] {
  const first = new Date(Date.UTC(year, month, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const start = addDays(toIso(first), -mondayOffset);
  return Array.from({ length: 42 }, (_, i) => {
    const date = addDays(start, i);
    return { date, inMonth: toUtc(date).getUTCMonth() === month };
  });
}

/**
 * Picking a day while choosing a range. `editing` says which end the person is setting:
 * the first day clears a last day that is now before it; a last day before the first day
 * becomes the new first day.
 */
export function pickInRange(
  range: DateRange,
  date: string,
  editing: "start" | "end",
): { range: DateRange; next: "start" | "end" | "done" } {
  if (editing === "start" || !range.start) {
    const end = range.end && range.end >= date ? range.end : null;
    return { range: { start: date, end }, next: end ? "done" : "end" };
  }
  if (date < range.start) return { range: { start: date, end: null }, next: "end" };
  return { range: { start: range.start, end: date }, next: "done" };
}

export function monthTitle({ year, month }: Month): string {
  return new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Fri, 12 Mar 2027" */
export function longDate(iso: string): string {
  return toUtc(iso).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "12 March", from YYYY-MM-DD or MM-DD. */
export function dayMonth(date: string): string {
  return toUtc(date.length === 5 ? `2028-${date}` : date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
}

/** "12 – 19 Mar 2027", naming the month and year only once when they're the same. */
export function shortRange(from: string, to: string): string {
  const part = (iso: string, options: Intl.DateTimeFormatOptions) =>
    toUtc(iso).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
  const end = part(to, { day: "numeric", month: "short", year: "numeric" });
  if (from === to) return end;
  const start = part(from, {
    day: "numeric",
    ...(from.slice(0, 7) !== to.slice(0, 7) && { month: "short" }),
    ...(from.slice(0, 4) !== to.slice(0, 4) && { year: "numeric" }),
  });
  return `${start} – ${end}`;
}

/** "March"; 0 = January. */
export function monthName(month: number): string {
  return new Date(Date.UTC(2028, month, 1)).toLocaleDateString("en-GB", {
    month: "long",
    timeZone: "UTC",
  });
}

/** "Friday 12 March 2027", for screen readers. */
export function spokenDate(iso: string): string {
  return toUtc(iso).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
