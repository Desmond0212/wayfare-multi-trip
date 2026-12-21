import {
  CATEGORIES,
  type Category,
  type Coordinates,
  type Destination,
  type Place,
} from "@/lib/model";
import { distanceKm, locationsOf } from "@/lib/places";

/** Places and Map share these URL search params, so a filtered view can be shared or refreshed. */
export interface PlaceSearch {
  q?: string | undefined;
  cat?: Category | undefined;
  /** Destination id. */
  city?: string | undefined;
  /** Only my ★ places. */
  star?: boolean | undefined;
  visited?: "yes" | "no" | undefined;
  /** The open place. */
  place?: string | undefined;
}

export function validatePlaceSearch(raw: Record<string, unknown>): PlaceSearch {
  const out: PlaceSearch = {};
  const q = raw["q"];
  if (typeof q === "string" && q.trim()) out.q = q.slice(0, 100);
  const cat = raw["cat"];
  if (typeof cat === "string" && (CATEGORIES as readonly string[]).includes(cat))
    out.cat = cat as Category;
  const city = raw["city"];
  if (typeof city === "string" && city) out.city = city;
  const star = raw["star"];
  if (star === true || star === "1" || star === 1 || star === "true") out.star = true;
  const visited = raw["visited"];
  if (visited === "yes" || visited === "no") out.visited = visited;
  const place = raw["place"];
  if (typeof place === "string" && place) out.place = place;
  return out;
}

export function hasFilters(search: PlaceSearch): boolean {
  return Boolean(search.q || search.cat || search.city || search.star || search.visited);
}

function normalise(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      // Vietnamese đ has no decomposed form.
      .replace(/đ/g, "d")
  );
}

export function filterPlaces(
  places: Place[],
  search: PlaceSearch,
  options: { starred: string[] },
): Place[] {
  const q = search.q ? normalise(search.q.trim()) : "";
  const starred = new Set(options.starred);
  return places.filter((place) => {
    if (search.cat && place.category !== search.cat) return false;
    if (search.city && place.destinationId !== search.city) return false;
    if (search.star && !starred.has(place.id)) return false;
    if (search.visited === "yes" && !place.visited) return false;
    if (search.visited === "no" && place.visited) return false;
    if (q) {
      const haystack = normalise(
        [
          place.name,
          place.altName,
          place.address,
          place.note,
          ...place.branches.map((b) => b.name ?? ""),
        ]
          .filter(Boolean)
          .join(" "),
      );
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/** Straight-line distance to the nearest location of a place, or null when unknown. */
export function placeDistanceKm(place: Place, from: Coordinates | null): number | null {
  if (!from) return null;
  const distances = locationsOf(place)
    .map((l) => (l.coords ? distanceKm(from, l.coords) : null))
    .filter((d): d is number => d !== null);
  return distances.length ? Math.min(...distances) : null;
}

/** Nearest first when a position is known (places without a pin last); otherwise by name. */
export function sortPlaces(places: Place[], from: Coordinates | null): Place[] {
  if (!from) return places;
  return [...places].sort((a, b) => {
    const da = placeDistanceKm(a, from);
    const db = placeDistanceKm(b, from);
    if (da === null && db === null) return a.name.localeCompare(b.name);
    if (da === null) return 1;
    if (db === null) return -1;
    return da - db;
  });
}

/** The country a place belongs to: its destination's, else the trip's first. */
export function countryOfPlace(
  place: Pick<Place, "destinationId">,
  destinations: Destination[],
): string | null {
  const own = destinations.find((d) => d.id === place.destinationId);
  return (own ?? destinations[0])?.countryCode ?? null;
}

/** A destination's centre, for lookups and the map's first view. */
export function destinationCentre(destination: Destination | undefined): Coordinates | null {
  return destination && destination.lat !== null && destination.lng !== null
    ? { lat: destination.lat, lng: destination.lng }
    : null;
}

export function destinationLabel(destination: Destination): string {
  return destination.city ?? destination.countryCode;
}

/** Today in local time as YYYY-MM-DD. */
export function todayIsoDate(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
