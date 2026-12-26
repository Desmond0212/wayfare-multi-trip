import { Loader2, LocateFixed, MapPin, Search, X } from "lucide-react";
import { useRef, useState } from "react";
import { LazyPinPickerMap } from "@/components/map/LazyTripMap";
import { useKept } from "@/components/places/KeepTyping";
import { SearchCredit } from "@/components/places/SearchCredit";
import { HttpError, geoSearch, type GeoSource, type PlaceCandidate } from "@/lib/api-client";
import { getDeviceLocation, requestDeviceLocation } from "@/lib/device-location";
import type { Coordinates } from "@/lib/model";
import { distanceKm } from "@/lib/places";

type Focus = { coords: Coordinates; zoom: number };

/** Where a pasted link pointed: an exact pin, or only where its map was looking. */
export type LinkSpot = Coordinates & { exact: boolean };

const NEAR_KM = 30;
/** A phone fix less precise than this only moves the map; the traveller taps the spot. */
export const GOOD_FIX_M = 50;

function searchFailed(error: unknown): string {
  if (error instanceof HttpError && (error.status === 503 || error.code.startsWith("lookup-")))
    return "The free map search is busy. Move the map yourself, or try again in a minute.";
  if (error instanceof TypeError) return "You're offline. Move the map yourself.";
  return "The search didn't work. Move the map yourself.";
}

function linkFocus(spot: LinkSpot | null): Focus | null {
  return spot ? { coords: { lat: spot.lat, lng: spot.lng }, zoom: spot.exact ? 17 : 15 } : null;
}

/**
 * Where the place is, set by the traveller: tap the map, use the phone's position, or search a
 * street nearby to move the map there first. Nothing is guessed: the pin is only ever where the
 * traveller put it.
 */
export function PinField({
  pin,
  onChange,
  centre,
  countryCode,
  startOpen = false,
  lookAt = null,
}: {
  pin: Coordinates | null;
  onChange: (pin: Coordinates | null) => void;
  /** The city's centre, where the map opens when there is no pin yet. */
  centre: Coordinates | null;
  countryCode: string | null;
  startOpen?: boolean;
  /** Open the map where a pasted link pointed. Only the traveller's tap sets the pin. */
  lookAt?: LinkSpot | null;
}) {
  const [open, setOpen] = useKept("edit:map", startOpen);
  const [query, setQuery] = useKept("edit:street", "");
  const [busy, setBusy] = useState<"searching" | "locating" | null>(null);
  const [results, setResults] = useState<PlaceCandidate[] | null>(null);
  /** Who answered the last street search; Geoapify stays credited while its result is shown. */
  const [credit, setCredit] = useState<GeoSource | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [tilesFailing, setTilesFailing] = useState(false);
  const [focus, setFocus] = useState<Focus | null>(() => linkFocus(lookAt));
  const request = useRef(0);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const mapBoxRef = useRef<HTMLDivElement>(null);

  /** Anything the traveller does by hand wins over a search or location still on its way. */
  function setPinByHand(next: Coordinates | null, note: string) {
    request.current++;
    setBusy(null);
    onChange(next);
    setMessage(note);
  }

  async function search() {
    const q = query.trim();
    if (q.length < 2 || busy) return;
    const mine = ++request.current;
    setBusy("searching");
    setMessage("Searching the map…");
    setResults(null);
    setCredit(null);
    try {
      // Only the city's centre goes to the server, never the pin (it may be where you stand).
      const found = await geoSearch({
        q,
        kind: "place",
        countries: countryCode ? [countryCode] : [],
        near: centre,
      });
      if (mine !== request.current) return;
      // A long street is often several pieces on the map; list each name and area once.
      const seen = new Set<string>();
      const unique = found.results.filter((c) => {
        const key = `${c.name}|${c.address ?? c.displayName}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      // Streets share names across a country; when some are near, show only those.
      const from = pin ?? centre;
      const near = from ? unique.filter((c) => distanceKm(from, c) <= NEAR_KM) : [];
      const shown = (near.length > 0 ? near : unique).slice(0, 5);
      setResults(shown);
      setCredit(found.source);
      setMessage(
        shown.length === 0
          ? "Nothing found by that name. Try a street or a landmark nearby."
          : `${shown.length === 1 ? "1 place" : `${shown.length} places`} found. Pick one to move the map there.`,
      );
    } catch (error) {
      if (mine === request.current) setMessage(searchFailed(error));
    } finally {
      if (mine === request.current) setBusy(null);
    }
  }

  async function pinWhereIAm() {
    const mine = ++request.current;
    setBusy("locating");
    setMessage("Finding where you are…");
    const coords = await requestDeviceLocation({ fresh: true });
    if (mine !== request.current) return;
    setBusy(null);
    if (!coords) {
      setMessage(
        getDeviceLocation().status === "denied"
          ? "Location is off for this site. Tap the map where the place is instead."
          : "Couldn't find where you are. Tap the map where the place is instead.",
      );
      return;
    }
    setFocus({ coords, zoom: 18 });
    const accuracy = getDeviceLocation().accuracy;
    if (accuracy === null || accuracy > GOOD_FIX_M) {
      setMessage(
        accuracy === null
          ? "Your phone didn't say how exact its position is, so we only moved the map there. Tap the exact spot."
          : `Your position is only accurate to about ${Math.round(accuracy)} m, so we only moved the map there. Tap the exact spot.`,
      );
      return;
    }
    onChange(coords);
    setMessage("Pinned where you are now. Drag the pin if it's a little off.");
  }

  function show(candidate: PlaceCandidate) {
    setFocus({ coords: { lat: candidate.lat, lng: candidate.lng }, zoom: 18 });
    setResults(null);
    setMessage(`Showing ${candidate.name}. Tap the map where the place is.`);
    // The list just disappeared; keep keyboard focus on the map instead of losing it.
    mapBoxRef.current?.querySelector<HTMLElement>(".leaflet-container")?.focus();
  }

  function toggle() {
    if (open) {
      // A reopened map starts at the pin, or where the link pointed; not an old search.
      setFocus(pin ? null : linkFocus(lookAt));
      setResults(null);
    }
    setOpen(!open);
  }

  const hint =
    lookAt && !pin
      ? lookAt.exact
        ? "The map opens where your link points. Tap the exact spot, or move the map and pin the middle (+)."
        : "The map opens around where your link's map was looking. Find the place and tap it."
      : "Tap the map where the place is, or move the map and pin the middle (+). Drag the pin to adjust.";

  return (
    <div className="space-y-2">
      <p className="flex items-start gap-1.5 text-sm">
        <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        {pin ? (
          <span>
            Pinned at {pin.lat.toFixed(5)}, {pin.lng.toFixed(5)}
          </span>
        ) : (
          <span className="text-muted-foreground">
            No pin yet. Without one, the place can&apos;t show on the map or in day routes.
          </span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          ref={toggleRef}
          type="button"
          onClick={toggle}
          aria-expanded={open}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-sm font-semibold"
        >
          {open ? "Hide the map" : pin ? "Move the pin" : "Set on the map"}
        </button>
        {pin && (
          <button
            type="button"
            onClick={() => {
              setPinByHand(null, "Pin removed.");
              // This button is about to disappear; keep keyboard focus nearby.
              toggleRef.current?.focus();
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-destructive"
          >
            <X className="size-4" aria-hidden /> Remove pin
          </button>
        )}
      </div>

      {/* Outside the map panel, so news like "Pin removed" is announced even when it's closed. */}
      <p role="status" className="text-xs text-muted-foreground empty:hidden">
        {message}
      </p>
      {open && (
        <div className="space-y-2 rounded-2xl border border-border p-2">
          <div className="flex gap-2">
            <input
              className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Search a street or landmark nearby"
              placeholder="Street or landmark nearby"
              enterKeyHint="search"
              value={query}
              onChange={(e) => {
                request.current++;
                setQuery(e.target.value);
                setResults(null);
                setBusy(null);
              }}
              onKeyDown={(e) => {
                // Enter searches here; it must not send the whole place form.
                if (e.key === "Enter") {
                  e.preventDefault();
                  void search();
                }
              }}
            />
            <button
              type="button"
              onClick={() => void search()}
              disabled={busy !== null || query.trim().length < 2}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground disabled:opacity-50"
            >
              {busy === "searching" ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Search className="size-4" aria-hidden />
              )}
              Search
            </button>
          </div>
          {results && results.length > 0 && (
            <ul className="space-y-1" aria-label="Places to move the map to">
              {results.map((c) => (
                <li key={c.ref}>
                  <button
                    type="button"
                    onClick={() => show(c)}
                    className="w-full rounded-xl bg-muted/60 px-3 py-2 text-left text-sm"
                  >
                    <span className="block font-semibold">{c.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {c.address ?? c.displayName}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {credit && (
            <SearchCredit source={credit} className="px-1 text-xs text-muted-foreground" />
          )}
          <button
            type="button"
            onClick={() => void pinWhereIAm()}
            disabled={busy !== null}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary disabled:opacity-50"
          >
            {busy === "locating" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <LocateFixed className="size-4" aria-hidden />
            )}
            I&apos;m there now: pin where I am
          </button>
          {!message && <p className="text-xs text-muted-foreground">{hint}</p>}
          {tilesFailing && (
            <p className="text-xs font-medium text-clay">
              Map tiles aren&apos;t loading. You may be offline; you can still type the coordinates.
            </p>
          )}
          <div ref={mapBoxRef} className="h-72 overflow-hidden rounded-xl border border-border">
            <LazyPinPickerMap
              pin={pin}
              start={centre}
              focus={focus}
              onPick={(coords) =>
                setPinByHand(
                  coords,
                  "Pin set. Drag it to adjust, or tap somewhere else to move it.",
                )
              }
              onTileError={() => setTilesFailing(true)}
              label="Map for setting the place's pin"
            />
          </div>
        </div>
      )}
    </div>
  );
}
