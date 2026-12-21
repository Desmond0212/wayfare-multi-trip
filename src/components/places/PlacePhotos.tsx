import { Camera, Loader2, Trash2 } from "lucide-react";
import { ExternalLink } from "@/components/ExternalLink";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useTrip } from "@/components/trip/TripContext";
import { HttpError, photoUrl, uploadPhoto } from "@/lib/api-client";
import type { Place } from "@/lib/model";
import { PhotoError, resizePhoto } from "@/lib/photo-resize";
import { getTripStore } from "@/lib/trip-store";

export function uploadErrorMessage(error: unknown): string {
  if (error instanceof PhotoError) return error.message;
  if (error instanceof HttpError) {
    if (error.code === "photos-not-set-up") return "Photos aren't set up on this site yet.";
    if (error.code === "photo-too-large") return "That photo is too large, even after shrinking.";
    if (error.code === "daily-limit")
      return "The free daily limit is reached. Try again after midnight UTC.";
    if (error.status === 403) return "Only people who can edit this trip can add photos.";
  }
  if (error instanceof TypeError)
    return "You're offline. Photos upload when you have a connection.";
  return "The photo couldn't be uploaded. Please try again.";
}

/** Upload button for editors. */
export function PhotoUploadButton({ place }: { place: Place }) {
  const { tripId, trip } = useTrip();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  if (!trip.canEdit) return null;

  async function onPick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const { blob, width, height } = await resizePhoto(file);
      await uploadPhoto(tripId, blob, { placeId: place.id, width, height });
      await getTripStore(tripId).poll();
      toast.success("Photo added");
    } catch (error) {
      toast.error(uploadErrorMessage(error));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-semibold disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Camera className="size-4" aria-hidden />
        )}
        {busy ? "Uploading…" : "Add photo"}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Choose a photo"
        onChange={(e) => void onPick(e.target.files?.[0])}
      />
    </>
  );
}

/** The Wikimedia picture (with its required credit) and the travellers' own photos. */
export function PlacePhotos({ place }: { place: Place }) {
  const { trip, actions } = useTrip();
  const own = trip.photos.filter((p) => p.placeId === place.id);
  if (!place.imageUrl && own.length === 0) return null;
  const memberName = (id: string | null) =>
    trip.members.find((m) => m.userId === id)?.name ?? "A traveller";

  return (
    <div className="no-scrollbar -mx-5 flex snap-x gap-2 overflow-x-auto px-5">
      {own.map((photo) => (
        <figure key={photo.id} className="relative w-64 shrink-0 snap-start">
          <img
            src={photoUrl(photo.id)}
            alt={`Photo of ${place.name}`}
            loading="lazy"
            className="aspect-[4/3] w-full rounded-2xl object-cover"
          />
          <figcaption className="mt-1 text-xs text-muted-foreground">
            Photo by {memberName(photo.uploadedBy)}
          </figcaption>
          {trip.canEdit && (
            <button
              type="button"
              aria-label="Delete this photo"
              onClick={() => {
                if (window.confirm("Delete this photo for everyone on the trip?"))
                  actions.removePhoto(photo.id);
              }}
              className="absolute right-2 top-2 grid size-9 place-items-center rounded-full bg-card/90 text-destructive"
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          )}
        </figure>
      ))}
      {place.imageUrl && (
        <figure className="w-64 shrink-0 snap-start">
          <img
            src={place.imageUrl}
            alt={`${place.name} (Wikimedia Commons)`}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="aspect-[4/3] w-full rounded-2xl object-cover"
          />
          <figcaption className="mt-1 text-xs text-muted-foreground">
            {place.imageCredit ?? "Wikimedia Commons contributor"}
            {place.imageLicence ? ` · ${place.imageLicence}` : ""}
            {place.imageSourceUrl && (
              <>
                {" · "}
                <ExternalLink
                  href={place.imageSourceUrl}
                  variant="plain"
                  className="inline min-h-0 text-[length:inherit] underline [&>svg]:inline [&>svg]:size-3 [&>svg]:align-[-1px]"
                >
                  Wikimedia Commons
                </ExternalLink>
              </>
            )}
          </figcaption>
        </figure>
      )}
    </div>
  );
}
