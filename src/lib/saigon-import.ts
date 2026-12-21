/**
 * Turns a Saigon Travel Companion backup ("Back up this device" JSON) into a Wayfare trip
 * bundle. The backup holds ids for the Saigon app's built-in places, so those come from
 * saigon-seed.ts; checked facts keep their check date, unchecked ones stay empty.
 */
import type { Category, PlaceBranch, Slot } from "@/lib/model";
import { SLOTS } from "@/lib/model";
import {
  SEED_PLACES,
  TRIP,
  TRIP_POINTS,
  type Place as SaigonPlace,
  type PlaceBranch as SaigonBranch,
} from "@/lib/saigon-seed";

export interface SaigonBackupData {
  favorites: string[];
  visited: string[];
  customPlaces: SaigonPlace[];
  days: {
    id: string;
    label?: string;
    start?: "hotel" | "device" | "airport";
    items: {
      id?: string;
      placeId?: string;
      point?: "hotel" | "airport";
      text?: string;
      slot?: string;
      time?: string;
      notes?: string;
      branchId?: string;
      done?: boolean;
    }[];
  }[];
  packing: { label: string; category?: string; done?: boolean }[];
  walkLimitKm?: number;
}

export type ParseResult = { ok: true; data: SaigonBackupData } | { ok: false; reason: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Checks the backup envelope the Saigon app writes. */
export function parseSaigonBackup(json: string): ParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, reason: "This file is not valid JSON." };
  }
  if (
    !isRecord(parsed) ||
    parsed["app"] !== "saigon-travel-companion" ||
    parsed["schemaVersion"] !== 1 ||
    !isRecord(parsed["data"])
  ) {
    return { ok: false, reason: "This isn't a Saigon Travel Companion backup file." };
  }
  const data = parsed["data"];
  if (
    !Array.isArray(data["favorites"]) ||
    !Array.isArray(data["visited"]) ||
    !Array.isArray(data["days"]) ||
    !Array.isArray(data["packing"])
  ) {
    return { ok: false, reason: "The backup is missing its trip data." };
  }
  const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  return {
    ok: true,
    data: {
      favorites: strings(data["favorites"]),
      visited: strings(data["visited"]),
      customPlaces: (Array.isArray(data["customPlaces"]) ? data["customPlaces"] : []).filter(
        (p): p is SaigonPlace =>
          isRecord(p) && typeof p["id"] === "string" && typeof p["name"] === "string",
      ),
      days: (data["days"] as unknown[]).filter(isRecord).map((d, i) => ({
        id: typeof d["id"] === "string" ? d["id"] : `day-${i + 1}`,
        ...(typeof d["label"] === "string" ? { label: d["label"] } : {}),
        ...(d["start"] === "hotel" || d["start"] === "airport" || d["start"] === "device"
          ? { start: d["start"] }
          : {}),
        items: (Array.isArray(d["items"]) ? d["items"] : []).filter(
          isRecord,
        ) as SaigonBackupData["days"][number]["items"],
      })),
      packing: (data["packing"] as unknown[])
        .filter((p): p is Record<string, unknown> => isRecord(p) && typeof p["label"] === "string")
        .map((p) => ({
          label: p["label"] as string,
          ...(typeof p["category"] === "string" ? { category: p["category"] } : {}),
          done: p["done"] === true,
        })),
      ...(typeof data["walkLimitKm"] === "number" ? { walkLimitKm: data["walkLimitKm"] } : {}),
    },
  };
}

// ---------- mapping ----------

const SAIGON_CATEGORIES: Record<string, Category> = {
  cafe: "cafe",
  attraction: "attraction",
  shopping: "shopping",
  food: "food",
  other: "other",
};

/** Fits the server's length limits without silently dropping a fact. */
function clip(value: string | undefined, max: number): string | null {
  if (!value || !value.trim()) return null;
  const text = value.trim();
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

function httpUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function isoDate(value: string | undefined): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

const BRANCH_ID = /^[A-Za-z0-9_-]{1,64}$/;

function mapBranch(branch: SaigonBranch): PlaceBranch | null {
  if (!BRANCH_ID.test(branch.id)) return null;
  const out: PlaceBranch = { id: branch.id };
  if (branch.name) out.name = branch.name.slice(0, 400);
  if (branch.address) out.address = branch.address.slice(0, 400);
  if (branch.coordinates) {
    out.lat = branch.coordinates.lat;
    out.lng = branch.coordinates.lng;
  }
  if (branch.openingHours) out.openingHours = branch.openingHours.slice(0, 400);
  if (branch.coordinatesApproximate) out.coordinatesApproximate = true;
  const notes = [branch.statusNote, branch.priceRange ? `Price: ${branch.priceRange}` : null]
    .filter(Boolean)
    .join(" ");
  if (notes) out.statusNote = notes.slice(0, 400);
  return out;
}

function mapPlace(place: SaigonPlace, id: string, destinationId: string, visited: boolean) {
  const verified = isoDate(
    place.verifiedOn ?? place.branches?.find((b) => b.verifiedOn)?.verifiedOn,
  );
  const branches = (place.branches ?? []).map(mapBranch).filter((b): b is PlaceBranch => !!b);
  return {
    id,
    destinationId,
    name: clip(place.name, 160) ?? "Unnamed place",
    altName: clip(place.altName, 160),
    category: SAIGON_CATEGORIES[place.category] ?? "other",
    note: clip(place.note, 2000),
    sourceUrl: httpUrl(place.sourceUrl),
    provider: "manual",
    lat: place.coordinates?.lat ?? null,
    lng: place.coordinates?.lng ?? null,
    coordinatesApproximate: place.coordinatesApproximate === true,
    address: clip(place.address, 300),
    openingHours: clip(place.openingHours, 400),
    priceRange: clip(place.priceRange, 80),
    rating:
      typeof place.rating === "number" && place.rating >= 0 && place.rating <= 5
        ? place.rating
        : null,
    reviewCount:
      typeof place.reviewCount === "number" &&
      Number.isInteger(place.reviewCount) &&
      place.reviewCount >= 0
        ? place.reviewCount
        : null,
    imageUrl: httpUrl(place.photo?.src),
    imageCredit: place.photo ? clip(place.photo.credit, 300) : null,
    imageSourceUrl: place.photo ? httpUrl(place.photo.sourceUrl) : null,
    factsSource: verified ? "saigon-app" : "traveller",
    fetchedOn: verified,
    statusNote: clip(place.statusNote, 600),
    branches,
    visited,
  };
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function isSlot(value: unknown): value is Slot {
  return typeof value === "string" && (SLOTS as readonly string[]).includes(value);
}

export interface SaigonImport {
  bundle: {
    title: string;
    startDate: string;
    endDate: string;
    travellers: number;
    currencies: Record<string, string>;
    destinations: Record<string, unknown>[];
    days: Record<string, unknown>[];
    places: Record<string, unknown>[];
    stops: Record<string, unknown>[];
    checklist: Record<string, unknown>[];
  };
  /** New ids of the places the traveller had starred (personal, saved after creating). */
  starred: string[];
  walkLimitKm: number | null;
  counts: { places: number; days: number; stops: number; checklist: number; skippedStops: number };
}

export const SAIGON_START = "2026-12-25";

export function buildSaigonImport(
  data: SaigonBackupData,
  newId: () => string = () => crypto.randomUUID(),
): SaigonImport {
  const destinationId = newId();
  const visited = new Set(data.visited);
  const ids = new Map<string, string>();
  const idFor = (old: string) => {
    if (!ids.has(old)) ids.set(old, newId());
    return ids.get(old)!;
  };

  // Built-in places, then the ones added on that phone (skipping any id clash).
  const sources: SaigonPlace[] = [...SEED_PLACES];
  for (const custom of data.customPlaces) {
    if (!sources.some((p) => p.id === custom.id)) sources.push(custom);
  }
  const places = sources.map((p) => mapPlace(p, idFor(p.id), destinationId, visited.has(p.id)));

  // The hotel and airport become places so routes can start and end there.
  const hotelId = newId();
  const airportId = newId();
  const hotel = TRIP_POINTS.hotel;
  const airport = TRIP_POINTS.airport;
  places.push(
    {
      ...mapPlace(
        { ...hotel.place, name: TRIP.hotel.name, verifiedOn: TRIP.hotel.verifiedOn },
        hotelId,
        destinationId,
        false,
      ),
      category: "stay",
      note: `Check-in ${TRIP.hotel.checkIn}. Check-out ${TRIP.hotel.checkOut}.`,
    },
    { ...mapPlace(airport.place, airportId, destinationId, false), category: "transport" },
  );

  const days: Record<string, unknown>[] = [];
  const stops: Record<string, unknown>[] = [];
  let skippedStops = 0;
  data.days.forEach((day, index) => {
    const dayId = newId();
    days.push({
      id: dayId,
      date: index < 3 ? addDays(SAIGON_START, index) : null,
      destinationId,
      label: clip(day.label, 80),
      startPlaceId: day.start === "airport" ? airportId : day.start === "device" ? null : hotelId,
      position: index + 1,
    });
    day.items.forEach((item, j) => {
      let placeId: string | null = null;
      let text: string | null = null;
      if (typeof item.placeId === "string") {
        if (!ids.has(item.placeId)) {
          skippedStops += 1;
          return;
        }
        placeId = ids.get(item.placeId)!;
      } else if (item.point === "hotel") placeId = hotelId;
      else if (item.point === "airport") placeId = airportId;
      else if (typeof item.text === "string" && item.text.trim()) text = clip(item.text, 300);
      else {
        skippedStops += 1;
        return;
      }
      stops.push({
        id: newId(),
        dayId,
        kind: placeId ? "place" : "note",
        placeId,
        text,
        branchId:
          typeof item.branchId === "string" && BRANCH_ID.test(item.branchId) ? item.branchId : null,
        slot: isSlot(item.slot) ? item.slot : null,
        time:
          typeof item.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(item.time)
            ? item.time
            : null,
        notes: clip(item.notes, 2000),
        done: item.done === true,
        position: j + 1,
      });
    });
  });

  const checklist = data.packing.map((item, index) => ({
    id: newId(),
    label: clip(item.label, 200) ?? "Item",
    category: clip(item.category, 60),
    done: item.done === true,
    position: index + 1,
  }));

  const lastDay = Math.max(0, Math.min(days.length, 3) - 1);
  return {
    bundle: {
      title: "Saigon long weekend",
      startDate: SAIGON_START,
      endDate: addDays(SAIGON_START, lastDay),
      travellers: 2,
      currencies: { VN: "VND" },
      destinations: [
        {
          id: destinationId,
          countryCode: "VN",
          city: TRIP.city,
          lat: TRIP.mapCenter.lat,
          lng: TRIP.mapCenter.lng,
          position: 1,
        },
      ],
      days,
      places,
      stops,
      checklist,
    },
    starred: data.favorites.filter((id) => ids.has(id)).map((id) => ids.get(id)!),
    walkLimitKm: typeof data.walkLimitKm === "number" ? data.walkLimitKm : null,
    counts: {
      places: places.length,
      days: days.length,
      stops: stops.length,
      checklist: checklist.length,
      skippedStops,
    },
  };
}
