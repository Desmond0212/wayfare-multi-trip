import type { TripRole, TripSummary } from "@/lib/api-client";

export type TripTab = "upcoming" | "shared" | "past";
export const TRIP_TABS: readonly TripTab[] = ["upcoming", "shared", "past"];

export function isTripTab(value: unknown): value is TripTab {
  return typeof value === "string" && (TRIP_TABS as readonly string[]).includes(value);
}

/** Local calendar date as YYYY-MM-DD. */
export function todayIso(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Past: the trip has ended. Shared with me: someone else's trip that hasn't ended.
 * Upcoming: your own trips that haven't ended, including ones without dates yet.
 */
export function tripTab(trip: TripSummary, today: string): TripTab {
  const lastDay = trip.endDate ?? trip.startDate;
  if (lastDay && lastDay < today) return "past";
  return trip.role === "owner" ? "upcoming" : "shared";
}

export function groupTrips(trips: TripSummary[], today: string): Record<TripTab, TripSummary[]> {
  const groups: Record<TripTab, TripSummary[]> = { upcoming: [], shared: [], past: [] };
  for (const trip of trips) groups[tripTab(trip, today)].push(trip);
  groups.past.reverse(); // most recent first
  return groups;
}

export const ROLE_LABELS: Record<TripRole, string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "Can view",
};

/** Flag emoji from an ISO 3166-1 alpha-2 code; empty for anything else. */
export function flagEmoji(countryCode: string): string {
  if (!/^[A-Za-z]{2}$/.test(countryCode)) return "";
  return String.fromCodePoint(
    ...[...countryCode.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  );
}

/** Whole days from today until the start date, or null when there is no future start. */
export function daysUntil(startDate: string | null, today: string): number | null {
  if (!startDate || startDate <= today) return null;
  const ms = Date.parse(`${startDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "25–27 Dec 2026", "30 Dec 2026 – 2 Jan 2027", or "Dates not set". */
export function formatDateRange(start: string | null, end: string | null): string {
  if (!start) return "Dates not set";
  const [sy, sm, sd] = start.split("-").map(Number) as [number, number, number];
  if (!end || end === start) return `${sd} ${MONTHS[sm - 1]} ${sy}`;
  const [ey, em, ed] = end.split("-").map(Number) as [number, number, number];
  if (sy === ey && sm === em) return `${sd}–${ed} ${MONTHS[sm - 1]} ${sy}`;
  if (sy === ey) return `${sd} ${MONTHS[sm - 1]} – ${ed} ${MONTHS[em - 1]} ${sy}`;
  return `${sd} ${MONTHS[sm - 1]} ${sy} – ${ed} ${MONTHS[em - 1]} ${ey}`;
}
