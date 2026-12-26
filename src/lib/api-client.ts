import { useQuery, useQueryClient } from "@tanstack/react-query";
import { forgetCardsOutside, forgetTripCards } from "@/lib/card-files";
import { hasGuestLinks } from "@/lib/guest-links";
import { checkCopiesOutside, clearTripCopies, LAST_USER_KEY } from "@/lib/trip-store";

export interface Me {
  user: {
    id: string;
    name: string;
    email: string | null;
    avatarUrl: string | null;
    provider: "google" | "dev";
  };
  prefs: { homeCurrency: string };
}

import type { LinkRole, MemberChange, Photo, TripRole } from "@/lib/model";
export type { LinkRole, TripRole };

export interface TripSummary {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  role: TripRole;
  memberCount: number;
  /** The first few people on it. Missing in a list saved by an older version. */
  members?: { userId: string; name: string; avatarUrl: string | null }[];
  countries: string[];
  ownerName: string | null;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin", ...init });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new HttpError(response.status, body.error ?? "request-failed");
  return body as T;
}

/** Not worth asking again: the server has said no, or the device knows it's offline. */
const noRetryOn401 = (count: number, error: unknown) =>
  !(error instanceof HttpError && error.status < 500) && navigator.onLine && count < 2;

const ME_KEY = "wayfare:me";

function savedMe(): Me | null {
  try {
    const me = JSON.parse(localStorage.getItem(ME_KEY) ?? "null") as Me | null;
    return typeof me?.user?.id === "string" ? me : null;
  } catch {
    return null;
  }
}

function rememberMe(me: Me) {
  try {
    // Someone else signed in after this phone's last session ran out: nothing of the last
    // person's (trips, passport details, arrival cards) may be left for them to find.
    const last = localStorage.getItem(LAST_USER_KEY);
    if (last && last !== me.user.id) clearTripCopies();
    localStorage.setItem(LAST_USER_KEY, me.user.id);
    localStorage.setItem(ME_KEY, JSON.stringify(me));
  } catch {
    // Storage blocked: Wayfare then needs a connection to open.
  }
}

/**
 * Who is signed in, or null. When the server can't answer it's whoever was signed in last on
 * this device, so saved trips and arrival cards open at an airport with no signal. Only the
 * server can say someone is signed out.
 */
export async function fetchMe(): Promise<Me | null> {
  const saved = savedMe();
  try {
    // A weak signal can hang for minutes; with a copy to fall back on, don't wait for it.
    const me = await apiFetch<Me>(
      "/api/me",
      saved || hasGuestLinks() ? { signal: AbortSignal.timeout(6000) } : {},
    );
    rememberMe(me);
    return me;
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      try {
        localStorage.removeItem(ME_KEY);
      } catch {
        // Storage blocked: nothing was remembered.
      }
      return null;
    }
    // Any other trouble (no signal, the free daily limit, a server error) isn't a reason to
    // hide what's already on the phone. The screens say for themselves what they can't load.
    if (saved) return saved;
    throw error;
  }
}

/** The signed-in user; `null` when signed out. */
export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: fetchMe,
    retry: noRetryOn401,
    staleTime: 60_000,
    // Run even when the browser says it's offline, to reach the saved copy; ask again after.
    networkMode: "always",
    refetchOnReconnect: "always",
  });
}

export function useTrips(enabled: boolean) {
  return useQuery({
    queryKey: ["trips"],
    queryFn: async () => {
      const { trips } = await apiFetch<{ trips: TripSummary[] }>("/api/trips");
      const ids = trips.map((t) => t.id);
      void forgetCardsOutside(ids).catch(() => {});
      void checkCopiesOutside(ids).catch(() => {});
      return trips;
    },
    enabled,
    retry: noRetryOn401,
    // Fail straight away when offline, so the home screen shows its saved list.
    networkMode: "always",
    refetchOnReconnect: "always",
  });
}

export function useAuthOptions() {
  return useQuery({
    queryKey: ["auth-options"],
    queryFn: () => apiFetch<{ google: boolean; dev: boolean }>("/api/auth/options"),
    staleTime: Infinity,
  });
}

export function useSignOut() {
  const queryClient = useQueryClient();
  return async () => {
    await apiFetch("/api/auth/signout", { method: "POST" });
    clearTripCopies();
    queryClient.clear();
  };
}

/** Deletes the account on the server, then forgets everything this device kept. */
export function useDeleteAccount() {
  const queryClient = useQueryClient();
  return async () => {
    await apiFetch("/api/me", { method: "DELETE" });
    clearTripCopies();
    queryClient.clear();
  };
}

// ---------- trips, sharing and lookup ----------

export interface CreateTripResult {
  id: string;
}

export function createTrip(bundle: unknown) {
  return apiFetch<CreateTripResult>("/api/trips", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(bundle),
  });
}

export function copyTrip(tripId: string) {
  return apiFetch<CreateTripResult>(`/api/trips/${tripId}/copy`, { method: "POST" });
}

export async function deleteTrip(tripId: string) {
  await apiFetch(`/api/trips/${tripId}`, { method: "DELETE" });
  forgetTripCards(tripId);
}

export async function leaveTrip(tripId: string) {
  await apiFetch(`/api/trips/${tripId}/leave`, { method: "POST" });
  forgetTripCards(tripId);
}

export function transferTrip(tripId: string, userId: string) {
  return apiFetch<object>(`/api/trips/${tripId}/transfer`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId }),
  });
}

export function setMemberRole(tripId: string, userId: string, role: LinkRole) {
  return apiFetch<MemberChange>(`/api/trips/${tripId}/members/${userId}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role }),
  });
}

export function removeMember(tripId: string, userId: string) {
  return apiFetch<MemberChange>(`/api/trips/${tripId}/members/${userId}`, { method: "DELETE" });
}

export function listInviteLinks(tripId: string) {
  return apiFetch<{ links: { role: LinkRole; createdAt: number }[] }>(`/api/trips/${tripId}/links`);
}

export function createInviteLink(tripId: string, role: LinkRole) {
  return apiFetch<{ token: string; role: LinkRole }>(`/api/trips/${tripId}/links`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ role }),
  });
}

export function revokeInviteLink(tripId: string, role: LinkRole) {
  return apiFetch(`/api/trips/${tripId}/links/${role}`, { method: "DELETE" });
}

export interface InvitePreview {
  tripId: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  role: LinkRole;
  inviterName: string;
  inviterAvatarUrl: string | null;
  memberCount: number;
  placeCount: number;
  dayCount: number;
  countries: string[];
  myRole: TripRole | null;
}

export function previewInvite(token: string) {
  return apiFetch<InvitePreview>(`/api/invites/${encodeURIComponent(token)}`);
}

/** What a link says to someone who isn't signed in. */
export type SignedOutInvite =
  { role: "viewer"; tripId: string } | { role: "editor"; inviterName: string };

export function lookAtInvite(token: string) {
  return apiFetch<SignedOutInvite>(`/api/invites/${encodeURIComponent(token)}`);
}

export function acceptInvite(token: string) {
  return apiFetch<{ tripId: string; role: TripRole }>(
    `/api/invites/${encodeURIComponent(token)}/accept`,
    {
      method: "POST",
    },
  );
}

export function saveHomeCurrency(homeCurrency: string) {
  return apiFetch<{ prefs: { homeCurrency: string } }>("/api/me/prefs", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ homeCurrency }),
  });
}

/** Uploads an already resized image. */
export function uploadPhoto(
  tripId: string,
  blob: Blob,
  info: { placeId?: string | null; width: number; height: number },
) {
  const params = new URLSearchParams({ width: String(info.width), height: String(info.height) });
  if (info.placeId) params.set("placeId", info.placeId);
  return apiFetch<{ id: string; version: number }>(`/api/trips/${tripId}/photos?${params}`, {
    method: "POST",
    headers: { "content-type": blob.type },
    body: blob,
  });
}

export function photoUrl(photo: Pick<Photo, "id" | "url">) {
  return photo.url ?? `/api/photos/${photo.id}`;
}

export function storageUsage() {
  return apiFetch<{ photos: { count: number; bytes: number } | null; limitBytes?: number }>(
    "/api/usage",
  );
}

// ---- place lookup (OpenStreetMap / Wikimedia, through our server) ----

/** Who answered a search: OpenStreetMap itself, or Geoapify (serving OpenStreetMap data). */
export type GeoSource = "openstreetmap" | "geoapify";

export interface PlaceCandidate {
  /** "N123" / "W456" / "R789" for OpenStreetMap; "G:…" for a Geoapify result without one. */
  ref: string;
  name: string;
  displayName: string;
  category: import("@/lib/model").Category;
  osmType: string;
  lat: number;
  lng: number;
  address: string | null;
  city: string | null;
  countryCode: string | null;
  openingHours: string | null;
  website: string | null;
  phone: string | null;
  wikidata: string | null;
  cuisine: string | null;
  distanceFromLinkM?: number;
}

export interface PlaceImage {
  url: string;
  credit: string;
  licence: string | null;
  sourceUrl: string;
}

export function geoSearch(params: {
  q: string;
  countries?: string[];
  near?: { lat: number; lng: number } | null;
  kind?: "place" | "city";
}) {
  const search = new URLSearchParams({ q: params.q });
  if (params.countries?.length) search.set("countries", params.countries.join(","));
  if (params.near) {
    search.set("lat", String(params.near.lat));
    search.set("lng", String(params.near.lng));
  }
  if (params.kind) search.set("kind", params.kind);
  return apiFetch<{ results: PlaceCandidate[]; source: GeoSource }>(`/api/geo/search?${search}`);
}

export function geoResolve(body: {
  input: string;
  near?: { lat: number; lng: number } | null;
  countryCodes?: string[];
}) {
  return apiFetch<{
    understood: {
      from: "google-link" | "link-title" | "text";
      name: string | null;
      lat: number | null;
      lng: number | null;
      /** True for a dropped pin or typed coordinates; false for where a map was looking. */
      exact: boolean;
    };
    candidates: PlaceCandidate[];
    source: GeoSource;
  }>("/api/geo/resolve", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** Details and a photo for a picked result. `candidate` is null when the map couldn't be asked. */
export function geoLookup(ref: string, wikidata: string | null = null) {
  const search = new URLSearchParams({ ref });
  if (wikidata) search.set("wikidata", wikidata);
  return apiFetch<{ candidate: PlaceCandidate | null; image: PlaceImage | null }>(
    `/api/geo/lookup?${search}`,
  );
}
