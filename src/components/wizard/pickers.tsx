/** Country and city search, shared by the new-trip wizard and trip settings. */
import { Search } from "lucide-react";
import { useId, useRef, useState } from "react";
import { inputClass } from "@/components/more/ui";
import { ExternalLink } from "@/components/ExternalLink";
import { geoSearch, HttpError, type GeoSource, type PlaceCandidate } from "@/lib/api-client";
import { countryName, flagEmoji, POPULAR_COUNTRIES, searchCountries } from "@/lib/countries";
import { cn } from "@/lib/utils";

export function CountryPicker({
  onPick,
  exclude = [],
  label = "Add a country",
}: {
  onPick: (code: string) => void;
  exclude?: string[];
  label?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const results = searchCountries(query).filter((c) => !exclude.includes(c.code));
  const popular = POPULAR_COUNTRIES.filter((c) => !exclude.includes(c));

  return (
    <div className="space-y-3">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          id={id}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search countries"
          autoComplete="off"
          className={cn(inputClass, "pl-9")}
        />
      </div>
      {query.trim() ? (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {results.length === 0 && (
            <li className="px-3 py-3 text-sm text-muted-foreground">
              No country matches “{query}”.
            </li>
          )}
          {results.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                onClick={() => {
                  onPick(c.code);
                  setQuery("");
                }}
                className="flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm hover:bg-secondary"
              >
                <span aria-hidden className="text-xl">
                  {c.flag}
                </span>
                {c.name}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Popular
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {popular.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onPick(code)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-sm font-medium hover:bg-secondary"
              >
                <span aria-hidden>{flagEmoji(code)}</span>
                {countryName(code)}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export interface PickedCity {
  city: string;
  lat: number;
  lng: number;
  osmRef: string | null;
}

/** City search inside one country (OpenStreetMap through our server). */
export function CitySearch({
  countryCode,
  onPick,
  exclude = [],
}: {
  countryCode: string;
  onPick: (city: PickedCity) => void;
  exclude?: string[];
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceCandidate[]>([]);
  const [source, setSource] = useState<GeoSource>("openstreetmap");
  // What was last searched for. OpenStreetMap's policy forbids search-as-you-type, so the
  // search runs only when asked (Enter or the Search button).
  const [searched, setSearched] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "error" | "busy" | "blocked">("idle");
  // Results handed to onPick here. A Geoapify city has no OpenStreetMap id to exclude it by.
  const [picked, setPicked] = useState<string[]>([]);
  const request = useRef(0);

  function search(event?: React.FormEvent) {
    event?.preventDefault();
    const q = query.trim();
    if (q.length < 2) return;
    const current = ++request.current;
    setSearched(q);
    setState("loading");
    geoSearch({ q, countries: [countryCode], kind: "city" })
      .then((r) => {
        if (current !== request.current) return;
        setResults(r.results);
        setSource(r.source);
        setState("idle");
      })
      .catch((error: unknown) => {
        if (current !== request.current) return;
        setResults([]);
        setState(
          !(error instanceof HttpError)
            ? "error"
            : error.code === "lookup-blocked"
              ? "blocked"
              : error.status === 503
                ? "busy"
                : "error",
        );
      });
  }

  const shown = results.filter((r) => !exclude.includes(r.ref) && !picked.includes(r.ref));

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="sr-only">
        Add a city in {countryName(countryCode)}
      </label>
      <form onSubmit={search} className="flex gap-2">
        <input
          id={id}
          type="search"
          enterKeyHint="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            // A new query drops the old one's results, even if they're still on their way.
            request.current++;
            setSearched(null);
            setResults([]);
            setState("idle");
          }}
          placeholder={`Add a city in ${countryName(countryCode)}`}
          autoComplete="off"
          className={inputClass}
        />
        <button
          type="submit"
          disabled={query.trim().length < 2 || state === "loading"}
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          <Search className="size-4" aria-hidden />
          Search
        </button>
      </form>
      {searched !== null && (
        <div aria-live="polite">
          {state === "loading" && <p className="px-1 text-sm text-muted-foreground">Searching…</p>}
          {state === "busy" && (
            <p className="px-1 text-sm text-destructive">
              The free map search is busy. Try again in a minute, or skip the city for now.
            </p>
          )}
          {state === "blocked" && (
            <p className="px-1 text-sm text-destructive">
              The free map search isn&apos;t answering Wayfare right now. Skip the city for now and
              add it later in trip settings.
            </p>
          )}
          {state === "error" && (
            <p className="px-1 text-sm text-destructive">
              Couldn&apos;t search right now. Try again, or skip the city for now.
            </p>
          )}
          {state === "idle" && shown.length === 0 && (
            <p className="px-1 text-sm text-muted-foreground">No city found for “{searched}”.</p>
          )}
          {state === "idle" && shown.length > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              {shown.slice(0, 6).map((r) => (
                <li key={r.ref}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!/^[NWR]\d+$/.test(r.ref)) setPicked((p) => [...p, r.ref]);
                      onPick({
                        city: r.name,
                        lat: r.lat,
                        lng: r.lng,
                        // Only OpenStreetMap ids; a Geoapify result without one has none.
                        osmRef: /^[NWR]\d+$/.test(r.ref) ? r.ref : null,
                      });
                      setQuery("");
                      setResults([]);
                      setSearched(null);
                    }}
                    className="flex min-h-11 w-full flex-col justify-center px-3 py-2 text-left hover:bg-secondary"
                  >
                    <span className="text-sm font-medium">{r.name}</span>
                    <span className="line-clamp-1 text-xs text-muted-foreground">
                      {r.displayName}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {state === "idle" && shown.length > 0 && source === "geoapify" && (
            <p className="mt-1 px-1 text-xs text-muted-foreground">
              Search by{" "}
              <ExternalLink
                href="https://www.geoapify.com/"
                variant="plain"
                className="min-h-0 text-xs"
              >
                Geoapify
              </ExternalLink>{" "}
              · © OpenStreetMap contributors
            </p>
          )}
        </div>
      )}
    </div>
  );
}
