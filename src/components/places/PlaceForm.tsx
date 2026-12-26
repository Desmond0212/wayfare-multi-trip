import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { newRowId } from "@/lib/trip-actions";
import {
  CATEGORIES,
  type Category,
  type Destination,
  type Place,
  type PlaceBranch,
} from "@/lib/model";
import { useKept } from "@/components/places/KeepTyping";
import { PinField, type LinkSpot } from "@/components/places/PinField";
import { destinationCentre, destinationLabel } from "@/lib/place-filters";
import { CATEGORY_META } from "@/lib/places";

export interface PlaceFormValues {
  name: string;
  altName: string | null;
  category: Category;
  destinationId: string | null;
  note: string | null;
  address: string | null;
  openingHours: string | null;
  website: string | null;
  phone: string | null;
  priceRange: string | null;
  sourceUrl: string | null;
  lat: number | null;
  lng: number | null;
  branches: PlaceBranch[];
}

/** Facts a traveller vouches for when they type them; editing one changes the place's source. */
export const FACT_FIELDS = [
  "address",
  "openingHours",
  "website",
  "phone",
  "priceRange",
  "lat",
  "lng",
] as const;

export function emptyPlaceValues(destinationId: string | null): PlaceFormValues {
  return {
    name: "",
    altName: null,
    category: "other",
    destinationId,
    note: null,
    address: null,
    openingHours: null,
    website: null,
    phone: null,
    priceRange: null,
    sourceUrl: null,
    lat: null,
    lng: null,
    branches: [],
  };
}

export function valuesFromPlace(place: Place): PlaceFormValues {
  return {
    name: place.name,
    altName: place.altName,
    category: place.category,
    destinationId: place.destinationId,
    note: place.note,
    address: place.address,
    openingHours: place.openingHours,
    website: place.website,
    phone: place.phone,
    priceRange: place.priceRange,
    sourceUrl: place.sourceUrl,
    lat: place.lat,
    lng: place.lng,
    branches: place.branches,
  };
}

/** "example.com" → "https://example.com/"; anything that isn't a web address → null. */
export function cleanUrl(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Both coordinates in range, or neither. */
export function cleanPin(
  lat: string,
  lng: string,
): { lat: number | null; lng: number | null } | "invalid" {
  if (!lat.trim() && !lng.trim()) return { lat: null, lng: null };
  const la = Number(lat);
  const lo = Number(lng);
  if (!lat.trim() || !lng.trim() || !Number.isFinite(la) || !Number.isFinite(lo)) return "invalid";
  if (Math.abs(la) > 90 || Math.abs(lo) > 180) return "invalid";
  return { lat: la, lng: lo };
}

const input =
  "h-11 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-semibold">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

type BranchPatch = { [K in keyof PlaceBranch]?: PlaceBranch[K] | undefined };

/** Drops unset and blank fields, so a branch keeps only what was entered. */
export function withoutEmpty(branch: BranchPatch & { id: string }): PlaceBranch {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(branch)) {
    if (value !== undefined && value !== "") out[key] = value;
  }
  return out as unknown as PlaceBranch;
}

const text = (value: string | null | undefined) => value ?? "";
const orNull = (value: string) => (value.trim() ? value.trim() : null);

export function PlaceForm({
  initial,
  destinations,
  submitLabel,
  onSubmit,
  onCancel,
  openMap = false,
  mapLookAt = null,
}: {
  initial: PlaceFormValues;
  destinations: Destination[];
  submitLabel: string;
  onSubmit: (values: PlaceFormValues) => void;
  onCancel: () => void;
  /** Show the map for setting the pin straight away (the free map didn't know the place). */
  openMap?: boolean;
  /** Where the pasted link pointed; the map opens there, but only a tap sets the pin. */
  mapLookAt?: LinkSpot | null;
}) {
  const [v, setV] = useKept("edit:form", {
    ...initial,
    websiteText: text(initial.website),
    sourceText: text(initial.sourceUrl),
    latText: initial.lat === null ? "" : String(initial.lat),
    lngText: initial.lng === null ? "" : String(initial.lng),
  });
  const [error, setError] = useState<string | null>(null);
  const [byNumbers, setByNumbers] = useKept("edit:by numbers", false);
  const set = (patch: Partial<typeof v>) => setV((current) => ({ ...current, ...patch }));
  const typedPin = cleanPin(v.latText, v.lngText);
  const pin =
    typedPin !== "invalid" && typedPin.lat !== null && typedPin.lng !== null
      ? { lat: typedPin.lat, lng: typedPin.lng }
      : null;
  const destination = destinations.find((d) => d.id === v.destinationId) ?? destinations[0];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!v.name.trim()) return setError("Give the place a name.");
    const pin = cleanPin(v.latText, v.lngText);
    if (pin === "invalid")
      return setError("Enter both latitude and longitude as numbers, or leave both empty.");
    const website = v.websiteText.trim() ? cleanUrl(v.websiteText) : null;
    if (v.websiteText.trim() && !website) return setError("The website isn't a web address.");
    const sourceUrl = v.sourceText.trim() ? cleanUrl(v.sourceText) : null;
    if (v.sourceText.trim() && !sourceUrl) return setError("The source link isn't a web address.");
    setError(null);
    onSubmit({
      name: v.name.trim().slice(0, 160),
      altName: orNull(text(v.altName)),
      category: v.category,
      destinationId: v.destinationId,
      note: orNull(text(v.note)),
      address: orNull(text(v.address)),
      openingHours: orNull(text(v.openingHours)),
      website,
      phone: orNull(text(v.phone)),
      priceRange: orNull(text(v.priceRange)),
      sourceUrl,
      lat: pin.lat,
      lng: pin.lng,
      branches: v.branches.map((b) =>
        withoutEmpty({ ...b, name: b.name?.trim(), address: b.address?.trim() }),
      ),
    });
  }

  function setBranch(id: string, patch: BranchPatch) {
    set({
      branches: v.branches.map((b) =>
        b.id === id ? withoutEmpty({ ...b, ...patch, id: b.id }) : b,
      ),
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Name">
        <input
          className={input}
          value={v.name}
          onChange={(e) => set({ name: e.target.value })}
          maxLength={160}
          required
        />
      </Field>
      <Field label="Other name (optional)" hint="For example the name in the local language.">
        <input
          className={input}
          value={text(v.altName)}
          onChange={(e) => set({ altName: e.target.value })}
          maxLength={160}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category">
          <select
            className={input}
            value={v.category}
            onChange={(e) => set({ category: e.target.value as Category })}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_META[c].label}
              </option>
            ))}
          </select>
        </Field>
        {destinations.length > 0 && (
          <Field label="City">
            <select
              className={input}
              value={v.destinationId ?? ""}
              onChange={(e) => set({ destinationId: e.target.value || null })}
            >
              {destinations.map((d) => (
                <option key={d.id} value={d.id}>
                  {destinationLabel(d)}
                </option>
              ))}
            </select>
          </Field>
        )}
      </div>
      <fieldset className="min-w-0 space-y-2">
        <legend className="text-sm font-semibold">Map pin</legend>
        <PinField
          pin={pin}
          onChange={(next) =>
            set({
              latText: next ? String(next.lat) : "",
              lngText: next ? String(next.lng) : "",
            })
          }
          centre={destinationCentre(destination)}
          countryCode={destination?.countryCode ?? null}
          startOpen={openMap}
          lookAt={mapLookAt}
        />
        <details
          className="text-sm"
          open={byNumbers}
          onToggle={(e) => setByNumbers(e.currentTarget.open)}
        >
          <summary className="min-h-11 cursor-pointer py-3 text-muted-foreground">
            Type the coordinates instead
          </summary>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Field label="Latitude">
              <input
                className={input}
                value={v.latText}
                onChange={(e) => set({ latText: e.target.value })}
                inputMode="decimal"
              />
            </Field>
            <Field label="Longitude">
              <input
                className={input}
                value={v.lngText}
                onChange={(e) => set({ lngText: e.target.value })}
                inputMode="decimal"
              />
            </Field>
          </div>
        </details>
      </fieldset>
      <Field label="Your note (optional)">
        <textarea
          className={`${input} h-auto min-h-20 py-2`}
          value={text(v.note)}
          onChange={(e) => set({ note: e.target.value })}
          maxLength={2000}
        />
      </Field>

      <fieldset className="space-y-4 rounded-2xl border border-border p-3">
        <legend className="px-1 text-sm font-semibold">Facts</legend>
        <p className="text-xs text-muted-foreground">
          Fill in only what you have checked. Empty facts show as “Not yet verified”.
        </p>
        <Field label="Address">
          <input
            className={input}
            value={text(v.address)}
            onChange={(e) => set({ address: e.target.value })}
            maxLength={300}
          />
        </Field>
        <Field label="Opening hours">
          <input
            className={input}
            value={text(v.openingHours)}
            onChange={(e) => set({ openingHours: e.target.value })}
            maxLength={400}
            placeholder="Mo-Su 09:00-22:00"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Website">
            <input
              className={input}
              value={v.websiteText}
              onChange={(e) => set({ websiteText: e.target.value })}
              inputMode="url"
            />
          </Field>
          <Field label="Phone">
            <input
              className={input}
              value={text(v.phone)}
              onChange={(e) => set({ phone: e.target.value })}
              inputMode="tel"
              maxLength={40}
            />
          </Field>
        </div>
        <Field label="Price range">
          <input
            className={input}
            value={text(v.priceRange)}
            onChange={(e) => set({ priceRange: e.target.value })}
            maxLength={80}
          />
        </Field>
      </fieldset>

      <Field label="Source link (optional)" hint="Where you found it: a TikTok, blog or Maps link.">
        <input
          className={input}
          value={v.sourceText}
          onChange={(e) => set({ sourceText: e.target.value })}
          inputMode="url"
        />
      </Field>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Branches</legend>
        <p className="text-xs text-muted-foreground">
          For a brand with several shops. Leave empty for a single place.
        </p>
        {v.branches.map((branch, index) => (
          <div key={branch.id} className="space-y-2 rounded-2xl border border-border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Branch {index + 1}</span>
              <button
                type="button"
                onClick={() => set({ branches: v.branches.filter((b) => b.id !== branch.id) })}
                className="grid size-9 place-items-center rounded-full text-destructive"
                aria-label={`Remove branch ${index + 1}`}
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            </div>
            <input
              className={input}
              aria-label={`Branch ${index + 1} name`}
              placeholder="Name"
              value={branch.name ?? ""}
              onChange={(e) => setBranch(branch.id, { name: e.target.value })}
            />
            <input
              className={input}
              aria-label={`Branch ${index + 1} address`}
              placeholder="Address"
              value={branch.address ?? ""}
              onChange={(e) => setBranch(branch.id, { address: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                className={input}
                aria-label={`Branch ${index + 1} latitude`}
                placeholder="Latitude"
                inputMode="decimal"
                defaultValue={branch.lat ?? ""}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setBranch(branch.id, {
                    lat: e.target.value && Number.isFinite(n) && Math.abs(n) <= 90 ? n : undefined,
                  });
                }}
              />
              <input
                className={input}
                aria-label={`Branch ${index + 1} longitude`}
                placeholder="Longitude"
                inputMode="decimal"
                defaultValue={branch.lng ?? ""}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setBranch(branch.id, {
                    lng: e.target.value && Number.isFinite(n) && Math.abs(n) <= 180 ? n : undefined,
                  });
                }}
              />
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => set({ branches: [...v.branches, { id: newRowId() }] })}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-dashed border-border px-4 text-sm font-semibold"
        >
          <Plus className="size-4" aria-hidden /> Add branch
        </button>
      </fieldset>

      {error && (
        <p role="alert" className="rounded-xl bg-clay-soft px-3 py-2 text-sm font-medium text-clay">
          {error}
        </p>
      )}
      <div className="sticky bottom-0 -mx-1 flex gap-2 bg-background/95 px-1 py-3 backdrop-blur">
        <button
          type="button"
          onClick={onCancel}
          className="h-12 flex-1 rounded-2xl border border-border bg-card font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="h-12 flex-1 rounded-2xl bg-primary font-semibold text-primary-foreground"
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
