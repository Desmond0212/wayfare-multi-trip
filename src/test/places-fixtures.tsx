import { render } from "@testing-library/react";
import { vi } from "vitest";
import type { ReactNode } from "react";
import { TripProvider, type TripContextValue } from "@/components/trip/TripContext";
import type { Destination, Place } from "@/lib/model";
import type { TripSnapshot } from "@/lib/trip-store";

export function makePlace(overrides: Partial<Place> = {}): Place {
  return {
    id: "p1",
    version: 1,
    deleted: false,
    updatedAt: 0,
    updatedBy: null,
    destinationId: "dest-1",
    name: "Bánh Mì Huỳnh Hoa",
    altName: null,
    category: "food",
    note: null,
    sourceUrl: null,
    addedBy: "u-alex",
    provider: "manual",
    providerRef: null,
    lat: null,
    lng: null,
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
    ...overrides,
  } as Place;
}

export const DESTINATION = {
  id: "dest-1",
  countryCode: "VN",
  city: "Ho Chi Minh City",
  lat: 10.776,
  lng: 106.7,
  osmRef: null,
  position: 1,
  version: 1,
  deleted: false,
  updatedAt: 0,
  updatedBy: null,
} as Destination;

export function makeActions() {
  return {
    addPlace: vi.fn(() => "new-place"),
    updatePlace: vi.fn(),
    removePlace: vi.fn(),
    toggleVisited: vi.fn(),
    toggleStar: vi.fn(),
    addStop: vi.fn(),
    removePhoto: vi.fn(),
    addComment: vi.fn(),
    removeComment: vi.fn(),
  };
}

interface TripOptions {
  places?: Place[];
  canEdit?: boolean;
  actions?: ReturnType<typeof makeActions>;
}

/** What `useTrip` gives the parts of a trip's screens. */
export function tripValue({
  places = [makePlace()],
  canEdit = true,
  actions = makeActions(),
}: TripOptions = {}) {
  const trip = {
    loaded: true,
    version: 1,
    trip: { id: "t1", title: "Saigon" },
    myRole: canEdit ? "editor" : "viewer",
    canEdit,
    members: [{ userId: "u-alex", name: "Alex", avatarUrl: null, role: "owner" }],
    prefs: { starred: [], walkLimitKm: 1.2 },
    destinations: [DESTINATION],
    days: [],
    stops: [],
    places,
    photos: [],
    comments: [],
    checklist: [],
    status: "idle",
    pendingCount: 0,
    errorMessage: null,
  } as unknown as TripSnapshot;
  return {
    tripId: "t1",
    trip,
    actions,
    me: {
      user: { id: "u-mei", name: "Mei", email: null, avatarUrl: null, provider: "dev" },
      prefs: { homeCurrency: "MYR" },
    },
  } as unknown as TripContextValue;
}

export function renderInTrip(ui: ReactNode, options: TripOptions = {}) {
  const actions = options.actions ?? makeActions();
  const value = tripValue({ ...options, actions });
  return { actions, ...render(<TripProvider value={value}>{ui}</TripProvider>) };
}
