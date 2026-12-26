import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { vi } from "vitest";
import { TripProvider, type TripContextValue } from "@/components/trip/TripContext";
import type { Me } from "@/lib/api-client";
import type { Day, Destination, Member, Place, Stop } from "@/lib/model";
import type { TripActions } from "@/lib/trip-actions";
import type { TripSnapshot } from "@/lib/trip-store";

const synced = (id: string) => ({ id, version: 1, deleted: false, updatedAt: 0, updatedBy: null });

export function place(
  id: string,
  name: string,
  lat: number | null,
  lng: number | null,
  extra: Partial<Place> = {},
): Place {
  return {
    ...synced(id),
    destinationId: "dest-1",
    name,
    altName: null,
    category: "food",
    note: null,
    sourceUrl: null,
    addedBy: null,
    provider: "manual",
    providerRef: null,
    lat,
    lng,
    coordinatesApproximate: false,
    address: null,
    openingHours: null,
    website: null,
    phone: null,
    priceRange: null,
    rating: null,
    reviewCount: null,
    wikidata: null,
    imageUrl: null,
    imageCredit: null,
    imageLicence: null,
    imageSourceUrl: null,
    factsSource: null,
    fetchedOn: null,
    statusNote: null,
    branches: [],
    visited: false,
    ...extra,
  };
}

export function stop(id: string, dayId: string, position: number, extra: Partial<Stop> = {}): Stop {
  return {
    ...synced(id),
    dayId,
    kind: "place",
    placeId: null,
    branchId: null,
    text: null,
    slot: null,
    time: null,
    notes: null,
    done: false,
    travel: null,
    position,
    ...extra,
  };
}

export function day(id: string, position: number, extra: Partial<Day> = {}): Day {
  return {
    ...synced(id),
    date: null,
    destinationId: "dest-1",
    label: null,
    startPlaceId: null,
    ride: null,
    position,
    ...extra,
  };
}

export function destination(id: string, countryCode: string, city: string | null): Destination {
  return { ...synced(id), countryCode, city, lat: null, lng: null, osmRef: null, position: 0 };
}

export function member(
  userId: string,
  name: string,
  role: Member["role"],
  lastActiveAt: number | null = null,
): Member {
  return { userId, name, avatarUrl: null, role, joinedAt: 0, lastActiveAt };
}

export function snapshot(extra: Partial<TripSnapshot> = {}): TripSnapshot {
  return {
    tripId: "trip-1",
    loaded: true,
    version: 1,
    trip: {
      id: "trip-1",
      title: "Japan in spring",
      startDate: "2027-03-12",
      endDate: "2027-03-19",
      travellers: 2,
      currency: null,
      currencies: {},
      version: 1,
      updatedAt: 0,
      updatedBy: null,
    },
    myRole: "owner",
    canEdit: true,
    guest: false,
    viewLinkOn: false,
    members: [member("me", "Desmond", "owner")],
    prefs: { starred: [], walkLimitKm: 1.2 },
    destinations: [destination("dest-1", "JP", "Tokyo")],
    days: [],
    stops: [],
    places: [],
    photos: [],
    comments: [],
    checklist: [],
    status: "synced",
    pausedUntil: null,
    pendingCount: 0,
    lastSyncedAt: null,
    errorMessage: null,
    ...extra,
  };
}

export function fakeActions(): TripActions {
  return new Proxy({} as TripActions, {
    get: (target, key) => {
      const record = target as unknown as Record<string | symbol, unknown>;
      if (!(key in record)) record[key] = vi.fn(() => "new-id");
      return record[key];
    },
  });
}

export const testMe: Me = {
  user: { id: "me", name: "Desmond", email: null, avatarUrl: null, provider: "dev" },
  prefs: { homeCurrency: "SGD" },
};

/** Renders `screen` as the trip route at `path`, inside a TripProvider. */
export function renderInTrip(
  screen: () => ReactNode,
  trip: TripSnapshot,
  { path = "/", initial = "/" }: { path?: string; initial?: string } = {},
) {
  const value: TripContextValue = { tripId: trip.tripId, trip, actions: fakeActions(), me: testMe };
  const root = createRootRoute();
  const route = createRoute({
    getParentRoute: () => root,
    path,
    validateSearch: (s: Record<string, unknown>) => s,
    component: () => <TripProvider value={value}>{screen()}</TripProvider>,
  });
  const router = createRouter({
    routeTree: root.addChildren([route]),
    history: createMemoryHistory({ initialEntries: [initial] }),
  });
  return { router, value, element: <RouterProvider router={router} /> };
}
