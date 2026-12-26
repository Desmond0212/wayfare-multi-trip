import { createFileRoute } from "@tanstack/react-router";
import { LocateFixed, Plus } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { AddPlaceDialog } from "@/components/places/AddPlaceDialog";
import { KeepTyping } from "@/components/places/KeepTyping";
import { PlaceCard } from "@/components/places/PlaceCard";
import { PlaceDetailsPane, PlaceDetailsSheet } from "@/components/places/PlaceDetailsSheet";
import { PlaceFilters } from "@/components/places/PlaceFilters";
import { useTrip } from "@/components/trip/TripContext";
import { useIsWide } from "@/hooks/use-wide";
import { requestDeviceLocation, useDeviceLocation } from "@/lib/device-location";
import { CATEGORIES } from "@/lib/model";
import {
  filterPlaces,
  hasFilters,
  placeDistanceKm,
  sortPlaces,
  validatePlaceSearch,
  type PlaceSearch,
} from "@/lib/place-filters";

export const Route = createFileRoute("/trips/$tripId/places")({
  validateSearch: validatePlaceSearch,
  component: PlacesScreen,
});

function PlacesScreen() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { trip } = useTrip();
  const wide = useIsWide();
  const location = useDeviceLocation();
  const [adding, setAdding] = useState(false);
  const from = location.coords;

  const setSearch = useCallback(
    (next: PlaceSearch) => void navigate({ search: next, replace: true }),
    [navigate],
  );
  const open = (placeId: string | undefined) =>
    void navigate({ search: (prev: PlaceSearch) => ({ ...prev, place: placeId }), replace: wide });

  const presentCategories = useMemo(
    () => CATEGORIES.filter((c) => trip.places.some((p) => p.category === c)),
    [trip.places],
  );
  const shown = useMemo(
    () => sortPlaces(filterPlaces(trip.places, search, { starred: trip.prefs.starred }), from),
    [trip.places, search, trip.prefs.starred, from],
  );
  const selected = trip.places.find((p) => p.id === search.place) ?? null;

  const list = (
    <section aria-label="Places" className="space-y-3">
      <PlaceFilters
        search={search}
        onChange={setSearch}
        destinations={trip.destinations}
        presentCategories={presentCategories}
      />
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <p aria-live="polite">
          {shown.length} of {trip.places.length} {trip.places.length === 1 ? "place" : "places"}
          {from ? ", nearest first" : ""}
        </p>
        {!from && trip.places.length > 0 && (
          <button
            type="button"
            onClick={() => void requestDeviceLocation()}
            disabled={location.status === "pending"}
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 font-medium text-primary"
          >
            <LocateFixed className="size-4" aria-hidden />
            {location.status === "denied" ? "Location is off" : "Sort by distance"}
          </button>
        )}
      </div>
      {trip.places.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border p-6 text-center">
          <p className="font-semibold">No places yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {trip.canEdit
              ? "Paste a Google Maps or TikTok link, or type a name, and we fill in the facts."
              : "The trip's editors haven't saved any places yet."}
          </p>
          {trip.canEdit && (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              <Plus className="size-4" aria-hidden /> Add the first place
            </button>
          )}
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          <p>No places match.</p>
          {hasFilters(search) && (
            <button
              type="button"
              onClick={() => setSearch({ place: search.place })}
              className="mt-2 min-h-11 font-semibold text-primary underline underline-offset-4"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-2">
          {shown.map((place) => (
            <li key={place.id}>
              <PlaceCard
                place={place}
                distanceKm={placeDistanceKm(place, from)}
                selected={place.id === search.place}
                onOpen={() => open(place.id)}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="px-4 pt-safe">
      <header className="flex items-center justify-between gap-3 pt-5 pb-3">
        <h1 className="font-display text-3xl font-bold">Places</h1>
        {trip.canEdit && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="size-4" aria-hidden /> Add place
          </button>
        )}
      </header>

      <KeepTyping of={selected?.id ?? null}>
        {wide ? (
          <div className="fold-split grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-6 pb-6">
            {list}
            <aside
              aria-label="Place details"
              // It ends above the tabs, or its last buttons would be behind them until the list is
              // scrolled. A phone on its side has less height to spare for that.
              className="sticky top-4 max-h-[calc(var(--page-height)-2rem)] self-start overflow-y-auto max-lg:max-h-[calc(var(--page-height)-10rem-env(safe-area-inset-bottom))] max-lg:low:max-h-[calc(var(--page-height)-8rem-env(safe-area-inset-bottom))]"
            >
              <PlaceDetailsPane place={selected} onClose={() => open(undefined)} />
            </aside>
          </div>
        ) : (
          <>
            {list}
            {/* Not over "Add a place", when the phone is closed while they fill that in. */}
            <PlaceDetailsSheet place={adding ? null : selected} onClose={() => open(undefined)} />
          </>
        )}
      </KeepTyping>

      {trip.canEdit && (
        <AddPlaceDialog
          open={adding}
          onOpenChange={setAdding}
          defaultDestinationId={search.city ?? trip.destinations[0]?.id ?? null}
          onAdded={(id) => open(id)}
        />
      )}
    </div>
  );
}
