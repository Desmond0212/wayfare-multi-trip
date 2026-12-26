import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  Globe,
  MapPin,
  Pencil,
  Phone,
  Star,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ExternalLink } from "@/components/ExternalLink";
import { AddToPlanButton } from "@/components/places/AddToPlanButton";
import { KeepField, useForget, useKept } from "@/components/places/KeepTyping";
import { PlaceComments } from "@/components/places/PlaceComments";
import {
  FACT_FIELDS,
  mergeBranches,
  PlaceForm,
  valuesFromPlace,
} from "@/components/places/PlaceForm";
import { PhotoUploadButton, PlacePhotos } from "@/components/places/PlacePhotos";
import { StarButton } from "@/components/places/StarButton";
import { useTrip } from "@/components/trip/TripContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Coordinates, Place, PlaceBranch, TravelMode } from "@/lib/model";
import { mapLinks } from "@/lib/map-links";
import { countryOfPlace, todayIsoDate } from "@/lib/place-filters";
import {
  CATEGORY_META,
  GRAB_COUNTRIES,
  coordsOf,
  factsSourceLabel,
  googleMapsSearchUrl,
  grabBookingUrl,
  locationsOf,
  openStreetMapUrl,
  sourceName,
} from "@/lib/places";
import { cn } from "@/lib/utils";

const UNVERIFIED = "Not yet verified";

function Fact({
  icon: Icon,
  label,
  value,
  required = false,
  children,
}: {
  icon: typeof MapPin;
  label: string;
  value: string | null;
  /** Always shown; reads "Not yet verified" when missing. */
  required?: boolean;
  children?: React.ReactNode;
}) {
  if (!value && !required) return null;
  return (
    <div className="flex gap-3 py-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
        <dd className={cn("text-sm break-words", !value && "italic text-muted-foreground")}>
          {children ?? value ?? UNVERIFIED}
        </dd>
      </div>
    </div>
  );
}

/** Whether an address or a pin of a branch was typed; a new name or a branch less isn't a fact. */
function branchFactsChanged(before: PlaceBranch[], now: PlaceBranch[] = before): boolean {
  return now.some((branch) => {
    const old = before.find((b) => b.id === branch.id);
    return (["address", "lat", "lng"] as const).some((key) => branch[key] !== old?.[key]);
  });
}

/** A place's facts, buttons and comments, or the form to change them. */
export function PlaceDetails(props: { place: Place; onClose?: () => void }) {
  return (
    <KeepField>
      <Details {...props} />
    </KeepField>
  );
}

function Details({ place, onClose }: { place: Place; onClose?: () => void }) {
  const { trip, actions, me } = useTrip();
  const [editing, setEditing] = useKept("editing", false);
  const forget = useForget();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const starred = trip.prefs.starred.includes(place.id);
  const meta = CATEGORY_META[place.category];
  const pin = coordsOf(place) ?? locationsOf(place).find((l) => l.coords)?.coords ?? null;
  const country = countryOfPlace(place, trip.destinations);
  const grab = pin && country && GRAB_COUNTRIES.has(country);
  /** From where they are, in the map app that works in this country. */
  const directionsTo = (coords: Coordinates, mode: TravelMode) => {
    const to = { coords, label: place.name };
    return mapLinks({
      countryCode: country ?? undefined,
      city: null,
      from: to,
      to,
      mode,
      fromHere: true,
    })[0]!.url;
  };
  const osmLink = openStreetMapUrl(place.provider === "osm" ? place.providerRef : null, pin);
  const fromOsm = place.provider === "osm" || place.factsSource === "openstreetmap";
  const source = factsSourceLabel(place);
  const addedBy = place.addedBy
    ? place.addedBy === me.user.id
      ? "you"
      : (trip.members.find((m) => m.userId === place.addedBy)?.name ?? "a former member")
    : null;

  function stopEditing() {
    forget("edit:");
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="p-4">
        <h2 className="mb-4 font-display text-xl font-bold">Edit {place.name}</h2>
        <PlaceForm
          initial={valuesFromPlace(place)}
          destinations={trip.destinations}
          submitLabel="Save"
          onCancel={stopEditing}
          onSubmit={(_, typed, opened) => {
            const branches =
              typed.branches && mergeBranches(place.branches, opened.branches, typed.branches);
            const changed = { ...typed, ...(branches ? { branches } : {}) };
            // A typed fact is the traveller's, so the source says "Added by a traveller".
            const factsChanged =
              FACT_FIELDS.some((field) => field in changed) ||
              branchFactsChanged(place.branches, branches);
            // "Pin is approximate" is about the pin: only a moved or removed pin clears it.
            const pinChanged = "lat" in changed;
            if (Object.keys(changed).length > 0)
              actions.updatePlace(place.id, {
                ...changed,
                ...(factsChanged
                  ? { factsSource: "traveller" as const, fetchedOn: todayIsoDate() }
                  : {}),
                ...(pinChanged ? { coordinatesApproximate: false } : {}),
              });
            stopEditing();
            toast.success("Saved");
          }}
        />
      </div>
    );
  }

  return (
    <article className="flex flex-col gap-4 p-4" aria-labelledby={`place-${place.id}-title`}>
      <header className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {meta.label}
          </p>
          <h2
            id={`place-${place.id}-title`}
            className="font-display text-2xl font-bold leading-tight"
          >
            {place.name}
          </h2>
          {place.altName && <p className="text-sm text-muted-foreground">{place.altName}</p>}
          {place.visited && (
            <p className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-primary">
              <CheckCircle2 className="size-4" aria-hidden /> Visited
            </p>
          )}
        </div>
        <StarButton
          starred={starred}
          name={place.name}
          onToggle={() => actions.toggleStar(place.id)}
        />
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted"
            aria-label="Close details"
          >
            <X className="size-5" aria-hidden />
          </button>
        )}
      </header>

      <PlacePhotos place={place} />

      {place.statusNote && (
        <p role="note" className="flex gap-2 rounded-xl bg-clay-soft px-3 py-2 text-sm text-clay">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {place.statusNote}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {pin ? (
          <>
            <ExternalLink href={directionsTo(pin, "walk")} variant="solid">
              Walk there
            </ExternalLink>
            <ExternalLink href={directionsTo(pin, "transit")}>Public transport</ExternalLink>
            <ExternalLink href={directionsTo(pin, "drive")}>Drive</ExternalLink>
          </>
        ) : (
          <ExternalLink href={googleMapsSearchUrl(place)} variant="solid">
            Find on Google Maps
          </ExternalLink>
        )}
        {grab && <ExternalLink href={grabBookingUrl(pin)}>Book a Grab</ExternalLink>}
        {osmLink && <ExternalLink href={osmLink}>OpenStreetMap</ExternalLink>}
      </div>

      {trip.canEdit && (
        <div className="flex flex-wrap gap-2">
          <AddToPlanButton place={place} />
          <button
            type="button"
            onClick={() => actions.toggleVisited(place.id)}
            aria-pressed={place.visited}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-input bg-card px-4 text-sm font-medium"
          >
            {place.visited ? (
              <CheckCircle2 className="size-4 text-primary" aria-hidden />
            ) : (
              <Circle className="size-4" aria-hidden />
            )}
            {place.visited ? "Visited" : "Mark visited"}
          </button>
          <PhotoUploadButton place={place} />
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-input bg-card px-4 text-sm font-medium"
          >
            <Pencil className="size-4" aria-hidden /> Edit
          </button>
        </div>
      )}

      <section aria-label="Facts">
        <dl className="divide-y divide-border rounded-2xl border border-border bg-card px-3">
          <Fact icon={MapPin} label="Address" value={place.address} required />
          <Fact icon={Clock} label="Opening hours" value={place.openingHours} required />
          <Fact icon={Globe} label="Website" value={place.website}>
            {place.website && (
              <ExternalLink href={place.website} variant="plain" className="min-h-0 break-all">
                {place.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
              </ExternalLink>
            )}
          </Fact>
          <Fact icon={Phone} label="Phone" value={place.phone}>
            {place.phone && (
              <a
                href={`tel:${place.phone.replace(/[^\d+]/g, "")}`}
                className="text-primary underline"
              >
                {place.phone}
              </a>
            )}
          </Fact>
          <Fact icon={Tag} label="Price" value={place.priceRange} />
          <Fact
            icon={Star}
            label="Rating"
            value={
              place.rating !== null
                ? `${place.rating.toFixed(1)} / 5${place.reviewCount ? ` (${place.reviewCount.toLocaleString()} reviews)` : ""}`
                : null
            }
          />
        </dl>
        <p className="mt-1.5 px-1 text-xs text-muted-foreground">
          {source ? `Facts: ${source}` : "Facts not checked yet."}
          {pin && place.coordinatesApproximate && " · Pin is approximate."}
          {!pin && " · No map pin yet."}
        </p>
      </section>

      {place.note && (
        <section aria-label="Note" className="rounded-2xl bg-muted/50 px-3 py-2">
          <p className="whitespace-pre-line text-sm">{place.note}</p>
        </section>
      )}

      {place.branches.length > 0 && (
        <section aria-labelledby={`place-${place.id}-branches`}>
          <h3 id={`place-${place.id}-branches`} className="mb-2 font-semibold">
            {place.branches.length} branches
          </h3>
          <ul className="space-y-2">
            {place.branches.map((branch, index) => {
              const coords = coordsOf({ lat: branch.lat, lng: branch.lng });
              return (
                <li key={branch.id} className="rounded-2xl border border-border bg-card p-3">
                  <p className="font-medium">{branch.name ?? `Branch ${index + 1}`}</p>
                  <p className={cn("text-sm", !branch.address && "italic text-muted-foreground")}>
                    {branch.address ?? `Address: ${UNVERIFIED}`}
                  </p>
                  {branch.openingHours && (
                    <p className="text-sm text-muted-foreground">{branch.openingHours}</p>
                  )}
                  {branch.statusNote && <p className="text-sm text-clay">{branch.statusNote}</p>}
                  <div className="mt-1">
                    {coords ? (
                      <ExternalLink href={directionsTo(coords, "walk")} variant="plain">
                        Directions
                      </ExternalLink>
                    ) : (
                      <ExternalLink
                        href={googleMapsSearchUrl({
                          name: `${place.name} ${branch.name ?? ""}`.trim(),
                          address: branch.address ?? null,
                        })}
                        variant="plain"
                      >
                        Find on Google Maps
                      </ExternalLink>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <footer className="space-y-1 text-xs text-muted-foreground">
        {place.sourceUrl && (
          <p>
            Found on{" "}
            <ExternalLink href={place.sourceUrl} variant="plain" className="min-h-0 text-xs">
              {sourceName(place.sourceUrl)}
            </ExternalLink>
          </p>
        )}
        {addedBy && <p>Added by {addedBy}</p>}
        {fromOsm && <p>Map data © OpenStreetMap contributors</p>}
      </footer>

      {!trip.guest && <PlaceComments placeId={place.id} />}

      {trip.canEdit && (
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 self-start rounded-full px-4 text-sm font-medium text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="size-4" aria-hidden /> Delete place
        </button>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {place.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              It goes for everyone on the trip, along with its spots in the plan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                actions.removePlace(place.id);
                toast.success(`Deleted ${place.name}`);
                onClose?.();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
