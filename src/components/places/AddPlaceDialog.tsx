import { ArrowLeft, Check, Link2, Loader2, MapPin, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { PlaceForm, emptyPlaceValues, type PlaceFormValues } from "@/components/places/PlaceForm";
import { useTrip } from "@/components/trip/TripContext";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsWide } from "@/hooks/use-wide";
import {
  HttpError,
  geoLookup,
  geoResolve,
  type PlaceCandidate,
  type PlaceImage,
} from "@/lib/api-client";
import { CATEGORIES, type Category, type Destination, type PlaceBranch } from "@/lib/model";
import { destinationCentre, destinationLabel, todayIsoDate } from "@/lib/place-filters";
import { CATEGORY_META, distanceKm, formatKm } from "@/lib/places";
import { newRowId } from "@/lib/trip-actions";
import { cn } from "@/lib/utils";

type Step =
  | { kind: "input" }
  | { kind: "searching" }
  | { kind: "choose"; understood: string | null; candidates: PlaceCandidate[] }
  | { kind: "preview"; picked: PlaceCandidate[]; image: PlaceImage | null; loading: boolean }
  | { kind: "manual"; name: string };

export function isLink(text: string): boolean {
  return /^https?:\/\/\S+$/i.test(text.trim());
}

export function lookupErrorMessage(error: unknown): string {
  if (error instanceof HttpError) {
    if (error.code === "lookup-busy" || error.status === 503)
      return "The free map lookup is busy right now. Wait a minute and try again, or enter the place yourself.";
    if (error.code === "bad-link")
      return "That link couldn't be read. Try pasting the place's name instead.";
    if (error.code === "empty-input") return "Paste a link or type a place name first.";
    if (error.status === 403) return "Only people who can edit this trip can add places.";
  }
  if (error instanceof TypeError)
    return "You're offline. Connect to look places up, or enter it yourself.";
  return "The lookup didn't work. Try again, or enter the place yourself.";
}

/** The trip destination a candidate belongs to: same country, nearest centre. */
export function destinationFor(
  candidate: PlaceCandidate,
  destinations: Destination[],
): string | null {
  const sameCountry = destinations.filter(
    (d) =>
      !candidate.countryCode || d.countryCode.toUpperCase() === candidate.countryCode.toUpperCase(),
  );
  const pool = sameCountry.length ? sameCountry : destinations;
  let best: Destination | undefined;
  let bestKm = Infinity;
  for (const d of pool) {
    const centre = destinationCentre(d);
    const km = centre ? distanceKm(centre, candidate) : Infinity;
    if (!best || km < bestKm) {
      best = d;
      bestKm = km;
    }
  }
  return best?.id ?? null;
}

/** The fields saved for the picked candidates: one place, or one brand with branches. */
export function placeFromCandidates(
  picked: PlaceCandidate[],
  options: {
    image: PlaceImage | null;
    category: Category;
    note: string;
    destinationId: string | null;
    input: string;
    today: string;
  },
) {
  const first = picked[0]!;
  const branches: PlaceBranch[] =
    picked.length > 1
      ? picked.map((c) => {
          const branch: PlaceBranch = {
            id: newRowId(),
            lat: c.lat,
            lng: c.lng,
            providerRef: c.ref,
          };
          if (c.name) branch.name = c.name;
          if (c.address) branch.address = c.address;
          if (c.openingHours) branch.openingHours = c.openingHours;
          return branch;
        })
      : [];
  return {
    name: first.name,
    category: options.category,
    destinationId: options.destinationId,
    note: options.note.trim() || null,
    sourceUrl: isLink(options.input) ? options.input.trim() : null,
    provider: "osm" as const,
    providerRef: first.ref,
    lat: first.lat,
    lng: first.lng,
    coordinatesApproximate: false,
    address: picked.length > 1 ? null : first.address,
    openingHours: picked.length > 1 ? null : first.openingHours,
    website: first.website,
    phone: picked.length > 1 ? null : first.phone,
    wikidata: first.wikidata,
    imageUrl: options.image?.url ?? null,
    imageCredit: options.image?.credit ?? null,
    imageLicence: options.image?.licence ?? null,
    imageSourceUrl: options.image?.sourceUrl ?? null,
    factsSource: "openstreetmap" as const,
    fetchedOn: options.today,
    branches,
  };
}

function SourceBadge() {
  return (
    <span className="ml-1.5 rounded-full bg-muted px-1.5 py-0.5 text-[0.65rem] font-semibold text-muted-foreground">
      OpenStreetMap
    </span>
  );
}

function PreviewFact({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="py-1.5">
      <dt className="text-xs font-semibold text-muted-foreground">
        {label}
        {value && <SourceBadge />}
      </dt>
      <dd className={cn("text-sm break-words", !value && "italic text-muted-foreground")}>
        {value ?? "Not yet verified"}
      </dd>
    </div>
  );
}

const field =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function AddPlaceDialog({
  open,
  onOpenChange,
  defaultDestinationId,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDestinationId: string | null;
  onAdded: (placeId: string) => void;
}) {
  const { trip, actions } = useTrip();
  const wide = useIsWide();
  const [step, setStep] = useState<Step>({ kind: "input" });
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [category, setCategory] = useState<Category>("other");
  const [note, setNote] = useState("");
  const [destinationId, setDestinationId] = useState<string | null>(defaultDestinationId);
  const request = useRef(0);

  const destinations = trip.destinations;
  const countryCodes = useMemo(
    () => [...new Set(destinations.map((d) => d.countryCode.toLowerCase()))],
    [destinations],
  );

  useEffect(() => {
    if (!open) return;
    request.current++;
    setStep({ kind: "input" });
    setInput("");
    setError(null);
    setSelected([]);
    setNote("");
    setDestinationId(defaultDestinationId ?? destinations[0]?.id ?? null);
    // Reset only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function find(event?: React.FormEvent) {
    event?.preventDefault();
    const text = input.trim();
    if (!text) return setError("Paste a link or type a place name first.");
    setError(null);
    const id = ++request.current;
    setStep({ kind: "searching" });
    const near = destinationCentre(destinations.find((d) => d.id === destinationId));
    try {
      const result = await geoResolve({ input: text, near, countryCodes });
      if (id !== request.current) return;
      setSelected(result.candidates.length === 1 ? [result.candidates[0]!.ref] : []);
      setStep({
        kind: "choose",
        understood: result.understood.name,
        candidates: result.candidates,
      });
    } catch (err) {
      if (id !== request.current) return;
      setError(lookupErrorMessage(err));
      setStep({ kind: "input" });
    }
  }

  async function preview(candidates: PlaceCandidate[]) {
    const picked = candidates.filter((c) => selected.includes(c.ref));
    if (!picked.length) return;
    const first = picked[0]!;
    setCategory(first.category);
    setDestinationId(destinationFor(first, destinations) ?? destinationId);
    const id = ++request.current;
    setStep({ kind: "preview", picked, image: null, loading: true });
    try {
      const looked = await geoLookup(first.ref);
      if (id !== request.current) return;
      setStep({
        kind: "preview",
        picked: [looked.candidate, ...picked.slice(1)],
        image: looked.image,
        loading: false,
      });
    } catch {
      // The search result already has the facts; only the photo is missing.
      if (id !== request.current) return;
      setStep({ kind: "preview", picked, image: null, loading: false });
    }
  }

  function save(picked: PlaceCandidate[], image: PlaceImage | null) {
    const id = actions.addPlace(
      placeFromCandidates(picked, {
        image,
        category,
        note,
        destinationId,
        input,
        today: todayIsoDate(),
      }),
    );
    toast.success(`Added ${picked[0]!.name}`);
    onOpenChange(false);
    onAdded(id);
  }

  function saveManual(values: PlaceFormValues) {
    const id = actions.addPlace({
      ...values,
      provider: "manual",
      providerRef: null,
      coordinatesApproximate: false,
      factsSource: "traveller",
      fetchedOn: todayIsoDate(),
    });
    toast.success(`Added ${values.name}`);
    onOpenChange(false);
    onAdded(id);
  }

  const back = (to: Step) => (
    <button
      type="button"
      onClick={() => {
        request.current++;
        setStep(to);
      }}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden /> Back
    </button>
  );

  const manualButton = (name: string) => (
    <button
      type="button"
      onClick={() => setStep({ kind: "manual", name })}
      className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4"
    >
      None of these: enter it myself
    </button>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        className={cn(
          "overflow-y-auto pb-safe",
          wide ? "w-full sm:max-w-md" : "max-h-[92svh] rounded-t-3xl",
        )}
      >
        <SheetHeader className="text-left">
          <SheetTitle>Add a place</SheetTitle>
          <SheetDescription>
            Paste a Google Maps, TikTok or blog link, or type a name. We fill in the facts from
            OpenStreetMap.
          </SheetDescription>
        </SheetHeader>

        <div className="px-4 pb-6">
          {(step.kind === "input" || step.kind === "searching") && (
            <form onSubmit={find} className="space-y-3">
              <label className="block">
                <span className="sr-only">Link or place name</span>
                <div className="relative">
                  {isLink(input) ? (
                    <Link2
                      className="absolute top-3 left-3 size-5 text-muted-foreground"
                      aria-hidden
                    />
                  ) : (
                    <Search
                      className="absolute top-3 left-3 size-5 text-muted-foreground"
                      aria-hidden
                    />
                  )}
                  <input
                    className={cn(field, "pl-10")}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="maps.app.goo.gl/… or Bánh Mì Huỳnh Hoa"
                    autoFocus
                    disabled={step.kind === "searching"}
                    maxLength={2000}
                    aria-label="Link or place name"
                  />
                </div>
              </label>
              {destinations.length > 1 && (
                <label className="block">
                  <span className="text-sm font-semibold">Look near</span>
                  <select
                    className={cn(field, "mt-1")}
                    value={destinationId ?? ""}
                    onChange={(e) => setDestinationId(e.target.value || null)}
                    disabled={step.kind === "searching"}
                  >
                    {destinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {destinationLabel(d)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {error && (
                <p role="alert" className="rounded-xl bg-clay-soft px-3 py-2 text-sm text-clay">
                  {error}
                </p>
              )}
              {step.kind === "searching" ? (
                <ol className="space-y-1.5 rounded-2xl bg-muted/50 p-3 text-sm" aria-live="polite">
                  <li className="flex items-center gap-2">
                    <Check className="size-4 text-primary" aria-hidden />
                    {isLink(input) ? "Reading the link" : "Reading the name"}
                  </li>
                  <li className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin" aria-hidden /> Searching OpenStreetMap
                  </li>
                </ol>
              ) : (
                <button
                  type="submit"
                  className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground"
                >
                  Find it
                </button>
              )}
              {step.kind === "input" && (
                <div className="text-center">{manualButton(isLink(input) ? "" : input.trim())}</div>
              )}
            </form>
          )}

          {step.kind === "choose" && (
            <div className="space-y-3">
              {back({ kind: "input" })}
              {step.candidates.length === 0 ? (
                <div className="space-y-2 rounded-2xl bg-muted/50 p-4 text-sm">
                  <p className="font-semibold">Nothing found on OpenStreetMap.</p>
                  <p className="text-muted-foreground">
                    {step.understood
                      ? `We read “${step.understood}” but couldn't find it on the map.`
                      : "Try the place's name, or add it yourself."}
                  </p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    {step.understood && <>We read “{step.understood}”. </>}
                    Pick the right one. Pick several to save a chain's branches together.
                  </p>
                  <ul className="space-y-2">
                    {step.candidates.map((c) => {
                      const on = selected.includes(c.ref);
                      return (
                        <li key={c.ref}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={on}
                            onClick={() =>
                              setSelected((s) =>
                                on ? s.filter((r) => r !== c.ref) : [...s, c.ref],
                              )
                            }
                            className={cn(
                              "flex w-full items-start gap-3 rounded-2xl border p-3 text-left",
                              on ? "border-primary bg-primary/5" : "border-border bg-card",
                            )}
                          >
                            <span
                              className={cn(
                                "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border",
                                on
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-input",
                              )}
                              aria-hidden
                            >
                              {on && <Check className="size-3.5" />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold">{c.name}</span>
                              <span className="block text-xs text-muted-foreground">
                                {CATEGORY_META[c.category].label}
                                {c.cuisine && ` · ${c.cuisine.replace(/;/g, ", ")}`}
                                {c.distanceFromLinkM !== undefined &&
                                  ` · ${formatKm(c.distanceFromLinkM / 1000)} from the link's pin`}
                              </span>
                              <span className="mt-0.5 block text-xs break-words text-muted-foreground">
                                {c.address ?? c.displayName}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <button
                    type="button"
                    disabled={!selected.length}
                    onClick={() => void preview(step.candidates)}
                    className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    {selected.length > 1 ? `Continue with ${selected.length} branches` : "Continue"}
                  </button>
                </>
              )}
              <div className="text-center">
                {manualButton(step.understood ?? (isLink(input) ? "" : input.trim()))}
              </div>
            </div>
          )}

          {step.kind === "preview" && (
            <div className="space-y-4">
              {back({ kind: "input" })}
              {step.loading ? (
                <div
                  className="flex items-center gap-2 text-sm text-muted-foreground"
                  aria-live="polite"
                >
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Getting the details and a
                  photo
                </div>
              ) : (
                <>
                  {step.image && (
                    <figure>
                      <img
                        src={step.image.url}
                        alt=""
                        className="aspect-video w-full rounded-2xl bg-muted object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <figcaption className="mt-1 text-[0.7rem] text-muted-foreground">
                        Photo: {step.image.credit}
                        {step.image.licence && `, ${step.image.licence}`} · Wikimedia Commons
                      </figcaption>
                    </figure>
                  )}
                  <div>
                    <h3 className="font-display text-xl font-bold">{step.picked[0]!.name}</h3>
                    {step.picked.length > 1 && (
                      <p className="text-sm text-muted-foreground">{step.picked.length} branches</p>
                    )}
                  </div>
                  {step.picked.length === 1 ? (
                    <dl className="divide-y divide-border rounded-2xl border border-border bg-card px-3">
                      <PreviewFact label="Address" value={step.picked[0]!.address} />
                      <PreviewFact label="Opening hours" value={step.picked[0]!.openingHours} />
                      {step.picked[0]!.website && (
                        <PreviewFact label="Website" value={step.picked[0]!.website} />
                      )}
                      {step.picked[0]!.phone && (
                        <PreviewFact label="Phone" value={step.picked[0]!.phone} />
                      )}
                    </dl>
                  ) : (
                    <ul className="space-y-1.5">
                      {step.picked.map((c) => (
                        <li key={c.ref} className="flex gap-2 text-sm">
                          <MapPin
                            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                            aria-hidden
                          />
                          <span className={cn(!c.address && "italic text-muted-foreground")}>
                            {c.address ?? "Address not yet verified"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <label className="block">
                    <span className="text-sm font-semibold">Category</span>
                    <select
                      className={cn(field, "mt-1")}
                      value={category}
                      onChange={(e) => setCategory(e.target.value as Category)}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {CATEGORY_META[c].label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {destinations.length > 1 && (
                    <label className="block">
                      <span className="text-sm font-semibold">City</span>
                      <select
                        className={cn(field, "mt-1")}
                        value={destinationId ?? ""}
                        onChange={(e) => setDestinationId(e.target.value || null)}
                      >
                        {destinations.map((d) => (
                          <option key={d.id} value={d.id}>
                            {destinationLabel(d)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="block">
                    <span className="text-sm font-semibold">Your note (optional)</span>
                    <textarea
                      className={cn(field, "mt-1 h-auto min-h-20 py-2")}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      maxLength={2000}
                      placeholder="Why it's worth going, what to order…"
                    />
                  </label>
                  <p className="text-xs text-muted-foreground">
                    Facts from OpenStreetMap, {todayIsoDate()}. © OpenStreetMap contributors.
                  </p>
                  <button
                    type="button"
                    onClick={() => save(step.picked, step.image)}
                    className="h-12 w-full rounded-2xl bg-primary font-semibold text-primary-foreground"
                  >
                    Save place
                  </button>
                </>
              )}
            </div>
          )}

          {step.kind === "manual" && (
            <div className="space-y-3">
              {back({ kind: "input" })}
              <PlaceForm
                initial={{
                  ...emptyPlaceValues(destinationId),
                  name: step.name,
                  sourceUrl: isLink(input) ? input.trim() : null,
                }}
                destinations={destinations}
                submitLabel="Save place"
                onCancel={() => onOpenChange(false)}
                onSubmit={saveManual}
              />
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
