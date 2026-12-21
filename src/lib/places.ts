import type { LucideIcon } from "lucide-react";
import {
  BedDouble,
  Coffee,
  Landmark,
  MapPin,
  Martini,
  ShoppingBag,
  TrainFront,
  Trees,
  UtensilsCrossed,
} from "lucide-react";
import type { Category, Coordinates, Place, PlaceBranch } from "@/lib/model";

export const CATEGORY_META: Record<Category, { label: string; plural: string; icon: LucideIcon }> =
  {
    food: { label: "Food", plural: "Food", icon: UtensilsCrossed },
    cafe: { label: "Café", plural: "Cafés", icon: Coffee },
    attraction: { label: "Sight", plural: "Sights", icon: Landmark },
    shopping: { label: "Shopping", plural: "Shopping", icon: ShoppingBag },
    nature: { label: "Nature", plural: "Nature", icon: Trees },
    nightlife: { label: "Nightlife", plural: "Nightlife", icon: Martini },
    stay: { label: "Stay", plural: "Stays", icon: BedDouble },
    transport: { label: "Transport", plural: "Transport", icon: TrainFront },
    other: { label: "Other", plural: "Other", icon: MapPin },
  };

export function distanceKm(from: Coordinates, to: Coordinates): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = radians(to.lat - from.lat);
  const dLng = radians(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatKm(km: number): string {
  const metres = Math.round((km * 1000) / 10) * 10;
  if (metres < 1000) return `${metres} m`;
  return `${km.toFixed(1)} km`;
}

/** A place's (or branch's) pin, only when it has checked coordinates. */
export function coordsOf(item: {
  lat: number | null | undefined;
  lng: number | null | undefined;
}): Coordinates | null {
  return typeof item.lat === "number" && typeof item.lng === "number"
    ? { lat: item.lat, lng: item.lng }
    : null;
}

/** Every location of a place: its branches, or the place itself. */
export function locationsOf(
  place: Place,
): { id: string; name: string; coords: Coordinates | null; branch: PlaceBranch | null }[] {
  if (place.branches.length) {
    return place.branches.map((branch) => ({
      id: branch.id,
      name: branch.name ?? place.name,
      coords: coordsOf({ lat: branch.lat, lng: branch.lng }),
      branch,
    }));
  }
  return [{ id: place.id, name: place.name, coords: coordsOf(place), branch: null }];
}

/** The branch nearest a point (for routes), or the place's own pin. */
export function nearestLocation(place: Place, from: Coordinates | null, branchId?: string | null) {
  const all = locationsOf(place);
  if (branchId) {
    const chosen = all.find((l) => l.id === branchId);
    if (chosen) return chosen;
  }
  const located = all.filter((l) => l.coords);
  if (!from || located.length <= 1) return located[0] ?? all[0]!;
  return located.reduce((best, l) =>
    distanceKm(from, l.coords!) < distanceKm(from, best.coords!) ? l : best,
  );
}

export function googleMapsSearchUrl(place: { name: string; address?: string | null }): string {
  const query = [place.name, place.address].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function googleDirectionsUrl(
  to: Coordinates,
  mode: "walking" | "driving" | "transit",
): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${to.lat}%2C${to.lng}&travelmode=${mode}`;
}

export function openStreetMapUrl(ref: string | null, coords: Coordinates | null): string | null {
  const match = ref ? /^([NWR])(\d+)$/.exec(ref) : null;
  if (match) {
    const type = { N: "node", W: "way", R: "relation" }[match[1] as "N" | "W" | "R"];
    return `https://www.openstreetmap.org/${type}/${match[2]}`;
  }
  return coords
    ? `https://www.openstreetmap.org/?mlat=${coords.lat}&mlon=${coords.lng}#map=18/${coords.lat}/${coords.lng}`
    : null;
}

/** Grab works in these countries; elsewhere we only offer Google Maps directions. */
export const GRAB_COUNTRIES = new Set(["SG", "MY", "TH", "VN", "ID", "PH", "KH", "MM"]);

/** Community-reported Grab deep link; if Grab ignores the drop-off its booking screen opens empty. */
export function grabBookingUrl(to: Coordinates): string {
  return `grab://open?screenType=BOOKING&dropOffLatitude=${to.lat}&dropOffLongitude=${to.lng}`;
}

/** Human label for where a place's facts came from. */
export function factsSourceLabel(place: Pick<Place, "factsSource" | "fetchedOn">): string | null {
  const when = place.fetchedOn ? `, ${formatIsoDate(place.fetchedOn)}` : "";
  switch (place.factsSource) {
    case "openstreetmap":
      return `OpenStreetMap${when}`;
    case "google":
      return `Google Maps${when}`;
    case "saigon-app":
      return `Checked for the Saigon app${when}`;
    case "traveller":
      return `Added by a traveller${when}`;
    default:
      return null;
  }
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatIsoDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Name of the site a link comes from, for "Source: TikTok". */
export function sourceName(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (/(^|\.)google\.[a-z.]+$/.test(host) || host === "maps.app.goo.gl" || host === "goo.gl")
      return "Google Maps";
    const known: Record<string, string> = {
      "tiktok.com": "TikTok",
      "instagram.com": "Instagram",
      "facebook.com": "Facebook",
      "youtube.com": "YouTube",
      "youtu.be": "YouTube",
      "xiaohongshu.com": "Xiaohongshu",
      "tripadvisor.com": "Tripadvisor",
      "openstreetmap.org": "OpenStreetMap",
    };
    return known[host] ?? host;
  } catch {
    return "Link";
  }
}
