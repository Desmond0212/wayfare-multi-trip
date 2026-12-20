import { CheckCircle2, MapPinOff } from "lucide-react";
import { AddToPlanButton } from "@/components/places/AddToPlanButton";
import { PlaceCover } from "@/components/places/PlaceCover";
import { StarButton } from "@/components/places/StarButton";
import { useTrip } from "@/components/trip/TripContext";
import type { Place } from "@/lib/model";
import { CATEGORY_META, formatKm, locationsOf } from "@/lib/places";
import { cn } from "@/lib/utils";

export function PlaceCard({
  place,
  distanceKm,
  selected,
  onOpen,
}: {
  place: Place;
  distanceKm: number | null;
  selected?: boolean;
  onOpen: () => void;
}) {
  const { trip, actions } = useTrip();
  const starred = trip.prefs.starred.includes(place.id);
  const located = locationsOf(place).some((l) => l.coords);
  const branches = place.branches.length;
  return (
    <article
      className={cn(
        "flex items-stretch gap-3 rounded-2xl border bg-card p-2.5 shadow-card transition-colors",
        selected ? "border-primary ring-2 ring-primary/20" : "border-border",
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        aria-current={selected ? "true" : undefined}
      >
        <PlaceCover
          place={place}
          photos={trip.photos}
          className="size-16 shrink-0 rounded-xl"
          iconClassName="size-6"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{place.name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <span>{CATEGORY_META[place.category].label}</span>
            {distanceKm !== null && <span>· {formatKm(distanceKm)}</span>}
            {branches > 1 && <span>· {branches} branches</span>}
            {!located && (
              <span className="inline-flex items-center gap-0.5">
                · <MapPinOff className="size-3" aria-hidden /> no pin
              </span>
            )}
          </span>
          {place.visited && (
            <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary">
              <CheckCircle2 className="size-3.5" aria-hidden /> Visited
            </span>
          )}
        </span>
      </button>
      <div className="flex shrink-0 flex-col items-end justify-between">
        <StarButton
          starred={starred}
          name={place.name}
          onToggle={() => actions.toggleStar(place.id)}
        />
        {trip.canEdit && <AddToPlanButton place={place} compact />}
      </div>
    </article>
  );
}
