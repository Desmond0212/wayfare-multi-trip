import { createFileRoute, Link } from "@tanstack/react-router";
import { List, LocateFixed, Loader2 } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { LazyTripMap } from "@/components/map/LazyTripMap";
import { mapPoints } from "@/components/map/map-points";
import { KeepTyping } from "@/components/places/KeepTyping";
import { PlaceCard } from "@/components/places/PlaceCard";
import { PlaceDetails } from "@/components/places/PlaceDetails";
import { PlaceDetailsSheet } from "@/components/places/PlaceDetailsSheet";
import { PlaceFilters } from "@/components/places/PlaceFilters";
import { useTrip } from "@/components/trip/TripContext";
import { useIsWide } from "@/hooks/use-wide";
import {
  requestDeviceLocation,
  useDeviceLocation,
  useLiveDeviceLocation,
} from "@/lib/device-location";
import { CATEGORIES } from "@/lib/model";
import {
  destinationCentre,
  destinationLabel,
  filterPlaces,
  placeDistanceKm,
  sortPlaces,
  validatePlaceSearch,
  type PlaceSearch,
} from "@/lib/place-filters";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/trips/$tripId/map")({
  validateSearch: validatePlaceSearch,
  component: MapScreen,
});

function MapScreen() {
  const { trip } = useTrip();
  const place = Route.useSearch({ select: (search) => search.place });
  return (
    <KeepTyping of={trip.places.some((p) => p.id === place) ? place! : null}>
      <MapPanes />
    </KeepTyping>
  );
}

function MapPanes() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { tripId, trip } = useTrip();
  const wide = useIsWide();
  const location = useDeviceLocation();
  useLiveDeviceLocation(true);
  const [centerRequest, setCenterRequest] = useState(0);
  const [tilesFailed, setTilesFailed] = useState(false);

  const setSearch = useCallback(
    (next: PlaceSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  );
  const open = useCallback(
    (placeId: string | undefined) =>
      void navigate({
        search: (prev: PlaceSearch) => ({ ...prev, place: placeId }),
        replace: wide,
      }),
    [navigate, wide],
  );

  const shown = useMemo(
    () =>
      sortPlaces(
        filterPlaces(trip.places, search, { starred: trip.prefs.starred }),
        location.coords,
      ),
    [trip.places, search, trip.prefs.starred, location.coords],
  );
  const points = useMemo(() => mapPoints(shown), [shown]);
  const presentCategories = useMemo(
    () => CATEGORIES.filter((c) => trip.places.some((p) => p.category === c)),
    [trip.places],
  );
  const destination = trip.destinations.find((d) => d.id === search.city) ?? trip.destinations[0];
  const centre = useMemo(() => destinationCentre(destination), [destination]);
  const selected = trip.places.find((p) => p.id === search.place) ?? null;
  const unpinned = shown.length - new Set(points.map((p) => p.placeId)).size;
  const me = useMemo(
    () => (location.coords ? { coords: location.coords, accuracy: location.accuracy } : null),
    [location.coords, location.accuracy],
  );

  const locate = () => {
    setCenterRequest((n) => n + 1);
    void requestDeviceLocation();
  };

  const map = (
    <div className="relative size-full overflow-hidden">
      <LazyTripMap
        points={points}
        selectedPlaceId={search.place ?? null}
        onSelect={open}
        starred={trip.prefs.starred}
        fallbackCentre={centre}
        label={`Map of ${trip.trip?.title ?? "the trip"}${destination ? `, ${destinationLabel(destination)}` : ""}`}
        me={me}
        centerRequest={centerRequest}
        onTileError={() => setTilesFailed(true)}
      />
      <div className="pointer-events-none absolute right-3 bottom-8 z-[500] flex flex-col items-end gap-2">
        <button
          type="button"
          onClick={locate}
          className="pointer-events-auto grid size-12 place-items-center rounded-full bg-card shadow-card"
          aria-label="Show where I am"
        >
          {location.status === "pending" ? (
            <Loader2 className="size-5 animate-spin" aria-hidden />
          ) : (
            <LocateFixed
              className={cn("size-5", location.status === "ok" && "text-[#1a73e8]")}
              aria-hidden
            />
          )}
        </button>
      </div>
      {(tilesFailed || location.status === "denied" || unpinned > 0) && (
        <p
          className="absolute bottom-8 left-3 z-[500] max-w-[70%] rounded-xl bg-card/95 px-3 py-1.5 text-xs text-muted-foreground shadow-card"
          role="status"
        >
          {tilesFailed
            ? "Map tiles aren't loading. You may be offline."
            : location.status === "denied"
              ? "Location is off for this site."
              : `${unpinned} ${unpinned === 1 ? "place has" : "places have"} no pin yet.`}
        </p>
      )}
    </div>
  );

  if (wide) {
    return (
      <div className="fold-split [--split-gap:0px] grid h-[calc(var(--page-height)-4rem-env(safe-area-inset-bottom))] grid-cols-[minmax(18rem,2fr)_3fr] gap-0 lg:h-[calc(var(--page-height)-1.5rem)]">
        <aside
          aria-label="Places on the map"
          className="min-h-0 overflow-y-auto border-r border-border"
        >
          {selected ? (
            <PlaceDetails key={selected.id} place={selected} onClose={() => open(undefined)} />
          ) : (
            <div className="space-y-3 p-4">
              <h1 className="font-display text-2xl font-bold">Map</h1>
              <PlaceFilters
                search={search}
                onChange={setSearch}
                destinations={trip.destinations}
                presentCategories={presentCategories}
              />
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {shown.length} {shown.length === 1 ? "place" : "places"}
              </p>
              <ul className="space-y-2">
                {shown.map((place) => (
                  <li key={place.id}>
                    <PlaceCard
                      place={place}
                      distanceKm={placeDistanceKm(place, location.coords)}
                      onOpen={() => open(place.id)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
        <div className="min-h-0">{map}</div>
      </div>
    );
  }

  return (
    <div className="relative h-[calc(var(--page-height)-4rem-env(safe-area-inset-bottom))]">
      <h1 className="sr-only">Map</h1>
      {map}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[500] space-y-2 bg-gradient-to-b from-background/95 via-background/70 to-transparent px-3 pt-safe pb-4">
        <div className="pointer-events-auto flex items-center gap-2 pt-2">
          <div className="min-w-0 flex-1">
            <PlaceFilters
              search={search}
              onChange={setSearch}
              destinations={trip.destinations}
              presentCategories={presentCategories}
              compact
            />
          </div>
          <Link
            to="/trips/$tripId/places"
            params={{ tripId }}
            search={search}
            className="grid size-11 shrink-0 place-items-center self-start rounded-full bg-card shadow-card"
            aria-label="Show as a list"
          >
            <List className="size-5" aria-hidden />
          </Link>
        </div>
      </div>
      <PlaceDetailsSheet place={selected} onClose={() => open(undefined)} />
    </div>
  );
}
