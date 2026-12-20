import type { Place } from "@/lib/model";
import { locationsOf } from "@/lib/places";

/** Kept apart from TripMap so screens can build pins without loading Leaflet. */
export interface MapPoint {
  id: string;
  placeId: string;
  name: string;
  category: Place["category"];
  coords: { lat: number; lng: number };
}

/** One pin per located place or branch; places without checked coordinates get none. */
export function mapPoints(places: Place[]): MapPoint[] {
  const out: MapPoint[] = [];
  for (const place of places) {
    for (const location of locationsOf(place)) {
      if (!location.coords) continue;
      out.push({
        id: `${place.id}:${location.id}`,
        placeId: place.id,
        name: location.branch
          ? `${place.name}${location.branch.name && location.branch.name !== place.name ? ` · ${location.branch.name}` : ""}`
          : place.name,
        category: place.category,
        coords: location.coords,
      });
    }
  }
  return out;
}
