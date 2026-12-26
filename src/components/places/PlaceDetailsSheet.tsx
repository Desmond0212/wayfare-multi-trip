import { PlaceDetails } from "@/components/places/PlaceDetails";
import { useTrip } from "@/components/trip/TripContext";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { Place } from "@/lib/model";

/** Phones: a place's details slide up over the list or the map. */
export function PlaceDetailsSheet({
  place,
  onClose,
}: {
  place: Place | null;
  onClose: () => void;
}) {
  const { trip } = useTrip();
  return (
    <Sheet open={place !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="max-h-[88svh] overflow-y-auto rounded-t-3xl p-0 pb-safe"
        hideClose
      >
        <SheetTitle className="sr-only">{place?.name ?? "Place"}</SheetTitle>
        <SheetDescription className="sr-only">
          {trip.guest ? "Details and directions" : "Details, directions and comments"}
        </SheetDescription>
        <div className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-muted" aria-hidden />
        {place && <PlaceDetails key={place.id} place={place} onClose={onClose} />}
      </SheetContent>
    </Sheet>
  );
}

/** Wide screens and unfolded foldables: details sit in the right pane. */
export function PlaceDetailsPane({ place, onClose }: { place: Place | null; onClose: () => void }) {
  const { trip } = useTrip();
  if (!place) {
    return (
      <div className="grid h-full min-h-60 place-items-center rounded-3xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        {trip.guest
          ? "Pick a place to see its facts, photos and directions."
          : "Pick a place to see its facts, photos, directions and comments."}
      </div>
    );
  }
  return (
    <div className="rounded-3xl border border-border bg-card shadow-card">
      <PlaceDetails key={place.id} place={place} onClose={onClose} />
    </div>
  );
}
