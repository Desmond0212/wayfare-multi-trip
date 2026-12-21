import type { Leg } from "@/lib/routing";
import { formatKm } from "@/lib/places";
import type { Day, Destination, Place, Slot, Stop } from "@/lib/model";

export const SLOT_LABELS: Record<Slot, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  coffee: "Coffee",
  night: "Night",
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Thu 12 Mar" for a YYYY-MM-DD date. */
export function shortDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return `${WEEKDAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

export function dayCity(day: Day, destinations: Destination[]): string | null {
  if (!day.destinationId) return null;
  return destinations.find((d) => d.id === day.destinationId)?.city ?? null;
}

/** Labels for a day: chip "D1 Tokyo", heading "Thu 12 Mar · Tokyo". */
export function dayTitles(day: Day, index: number, destinations: Destination[]) {
  const city = dayCity(day, destinations);
  const chip = [`D${index + 1}`, city].filter(Boolean).join(" ");
  const heading = [day.date ? shortDate(day.date) : `Day ${index + 1}`, city]
    .filter(Boolean)
    .join(" · ");
  return { chip, heading, label: day.label };
}

const START_KEY = "wayfare:day-start:";

/** "Start from my location" is a choice for this phone only. */
export function startsFromDevice(dayId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(`${START_KEY}${dayId}`) === "device";
  } catch {
    return false;
  }
}

export function setStartsFromDevice(dayId: string, on: boolean) {
  try {
    if (on) window.localStorage.setItem(`${START_KEY}${dayId}`, "device");
    else window.localStorage.removeItem(`${START_KEY}${dayId}`);
  } catch {
    // storage blocked: the choice lasts for this visit only
  }
}

/** The words for a leg, kept apart from the component so they can be tested. */
export function legText(
  leg: Leg,
  rideWord: "taxi" | "Grab",
): { main: string; hint: string | null } {
  if (leg.source === "straight-line") {
    return {
      main: `≈ ${formatKm(leg.straightKm)} straight line — route unavailable`,
      hint: leg.verdict === "likely-ride" ? `likely a ${rideWord}` : "probably walkable",
    };
  }
  if (leg.verdict === "walk") {
    return { main: `${formatKm(leg.routeKm!)} · ${leg.minutes} min walk`, hint: null };
  }
  const drive = leg.carMinutes ? ` · ~${leg.carMinutes} min drive without traffic` : "";
  return {
    main: `${formatKm(leg.routeKm!)}${drive}`,
    hint: rideWord === "Grab" ? "book a Grab" : "take a taxi",
  };
}

/** What a stop is called: its place's name, or the note's text. */
export function stopTitle(stop: Stop, place: Place | undefined): string {
  return stop.kind === "place" && stop.placeId
    ? (place?.name ?? "Removed place")
    : (stop.text ?? "Note");
}
