/** New trip in three steps: where, when, who. Wide screens show a live summary beside the form. */
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowDown, ArrowLeft, ArrowUp, Copy, MapPin, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { inputClass, primaryButton, secondaryButton } from "@/components/more/ui";
import { CitySearch, CountryPicker } from "@/components/wizard/pickers";
import {
  buildTripBundle,
  checkWizard,
  datesBetween,
  splitDays,
  stopLabel,
  stopsOf,
  suggestTitle,
  type WizardCountry,
  type WizardInput,
  type WizardProblem,
} from "@/components/wizard/bundle";
import { copyTrip, createTrip, HttpError, useTrips, type Me } from "@/lib/api-client";
import {
  countryName,
  currencyName,
  currencyOptions,
  essentialsFor,
  flagEmoji,
} from "@/lib/countries";
import { formatDateRange } from "@/lib/trips";
import { cn } from "@/lib/utils";

const STEPS = ["Where", "When", "Who"] as const;

const PROBLEM_TEXT: Record<WizardProblem, string> = {
  "no-destination": "Add at least one country.",
  "end-before-start": "The last day can't be before the first day.",
  "no-title": "Give the trip a name.",
  "too-many-days": "A trip can have up to 120 days.",
};

const newKey = () => crypto.randomUUID();

function dayName(date: string | null, index: number): string {
  if (!date) return `Day ${index + 1}`;
  const d = new Date(`${date}T00:00:00Z`);
  return `Day ${index + 1} · ${d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}`;
}

export function NewTripWizard({ me }: { me: Me }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [countries, setCountries] = useState<WizardCountry[]>([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [undated, setUndated] = useState(false);
  const [undatedDays, setUndatedDays] = useState(3);
  const [dayOverrides, setDayOverrides] = useState<Record<number, string>>({});
  const [title, setTitle] = useState<string | null>(null);
  const [travellers, setTravellers] = useState(2);
  const [currency, setCurrency] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showProblems, setShowProblems] = useState(false);

  const stops = stopsOf(countries);
  const stopKeys = stops.map((s) => s.key);
  const dates = undated ? [] : datesBetween(startDate || null, endDate || null);
  const dayCount = undated ? undatedDays : dates.length;
  const dayStops = splitDays(dayCount, stopKeys).map((key, i) =>
    dayOverrides[i] && stopKeys.includes(dayOverrides[i]!) ? dayOverrides[i]! : key,
  );
  const shownTitle = title ?? suggestTitle(stops);
  const firstCountry = countries[0]?.countryCode;
  const shownCurrency =
    currency ?? (firstCountry && essentialsFor(firstCountry)?.currency) ?? me.prefs.homeCurrency;

  const input: WizardInput = {
    countries,
    startDate: undated ? null : startDate || null,
    endDate: undated ? null : endDate || null,
    undatedDays: undated ? undatedDays : 0,
    dayStops,
    title: shownTitle,
    travellers,
    currency: shownCurrency,
  };
  const problems = checkWizard(input);
  const stepProblems: WizardProblem[][] = [
    problems.filter((p) => p === "no-destination"),
    problems.filter((p) => p === "end-before-start" || p === "too-many-days"),
    problems.filter((p) => p === "no-title"),
  ];

  function updateCountry(key: string, change: (c: WizardCountry) => WizardCountry) {
    setCountries((list) => list.map((c) => (c.key === key ? change(c) : c)));
    setDayOverrides({});
  }

  function moveCountry(index: number, by: -1 | 1) {
    setCountries((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(index + by, 0, item!);
      return next;
    });
    setDayOverrides({});
  }

  function next() {
    if (stepProblems[step]!.length) {
      setShowProblems(true);
      return;
    }
    setShowProblems(false);
    setStep((s) => s + 1);
  }

  async function create() {
    if (problems.length) {
      setShowProblems(true);
      const firstBad = stepProblems.findIndex((p) => p.length);
      if (firstBad >= 0) setStep(firstBad);
      return;
    }
    setBusy(true);
    try {
      const { id } = await createTrip(buildTripBundle(input));
      await queryClient.invalidateQueries({ queryKey: ["trips"] });
      await navigate({ to: "/trips/$tripId", params: { tripId: id } });
    } catch (error) {
      toast.error(
        error instanceof HttpError && error.status < 500
          ? "Some trip details weren't accepted. Check them and try again."
          : "Couldn't create the trip. Check your connection and try again.",
      );
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]">
      <Link
        to="/"
        className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-muted-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Your trips
      </Link>
      <h1 className="font-display text-3xl font-semibold tracking-tight">New trip</h1>

      <ol className="mt-4 grid grid-cols-3 gap-2" aria-label="Steps">
        {STEPS.map((name, i) => (
          <li key={name}>
            <button
              type="button"
              onClick={() => (i < step ? setStep(i) : undefined)}
              disabled={i > step}
              aria-current={i === step ? "step" : undefined}
              className="flex min-h-11 w-full flex-col items-start gap-1 text-left disabled:cursor-default"
            >
              <span
                className={cn(
                  "h-1.5 w-full rounded-full",
                  i <= step ? "bg-primary" : "bg-secondary",
                )}
              />
              <span
                className={cn(
                  "text-xs font-semibold",
                  i === step ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {i + 1}. {name}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className="fold-split mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_15rem]">
        <div className="min-w-0 space-y-5">
          {step === 0 && (
            <>
              <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-card">
                <h2 className="text-lg font-semibold">Where are you going?</h2>
                <p className="text-sm text-muted-foreground">
                  Add one or more countries in the order you&apos;ll visit them. Cities are
                  optional; they help the map and the day plan.
                </p>
                {countries.length > 0 && (
                  <ol className="space-y-3">
                    {countries.map((country, index) => (
                      <li
                        key={country.key}
                        className="rounded-xl border border-border bg-background p-3"
                      >
                        <div className="flex items-center gap-2">
                          <span aria-hidden className="text-2xl">
                            {flagEmoji(country.countryCode)}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-semibold">
                            {countryName(country.countryCode)}
                          </span>
                          <button
                            type="button"
                            className="grid size-11 place-items-center rounded-full disabled:opacity-30"
                            onClick={() => moveCountry(index, -1)}
                            disabled={index === 0}
                            aria-label={`Move ${countryName(country.countryCode)} earlier`}
                          >
                            <ArrowUp className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="grid size-11 place-items-center rounded-full disabled:opacity-30"
                            onClick={() => moveCountry(index, 1)}
                            disabled={index === countries.length - 1}
                            aria-label={`Move ${countryName(country.countryCode)} later`}
                          >
                            <ArrowDown className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            className="grid size-11 place-items-center rounded-full text-destructive"
                            onClick={() => {
                              setCountries((list) => list.filter((c) => c.key !== country.key));
                              setDayOverrides({});
                            }}
                            aria-label={`Remove ${countryName(country.countryCode)}`}
                          >
                            <X className="size-4" aria-hidden />
                          </button>
                        </div>
                        {country.cities.length > 0 && (
                          <ul className="mt-2 flex flex-wrap gap-2">
                            {country.cities.map((city) => (
                              <li
                                key={city.key}
                                className="inline-flex items-center gap-1 rounded-full bg-secondary py-1 pl-3 pr-1 text-sm"
                              >
                                <MapPin className="size-3.5" aria-hidden />
                                {city.city}
                                <button
                                  type="button"
                                  className="grid size-9 place-items-center rounded-full"
                                  aria-label={`Remove ${city.city}`}
                                  onClick={() =>
                                    updateCountry(country.key, (c) => ({
                                      ...c,
                                      cities: c.cities.filter((x) => x.key !== city.key),
                                    }))
                                  }
                                >
                                  <X className="size-3.5" aria-hidden />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="mt-2">
                          <CitySearch
                            countryCode={country.countryCode}
                            exclude={country.cities.flatMap((c) => (c.osmRef ? [c.osmRef] : []))}
                            onPick={(city) =>
                              updateCountry(country.key, (c) => ({
                                ...c,
                                cities: [...c.cities, { key: newKey(), ...city }],
                              }))
                            }
                          />
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                <CountryPicker
                  label={countries.length ? "Add another country" : "Choose a country"}
                  exclude={countries.map((c) => c.countryCode)}
                  onPick={(code) => {
                    setCountries((list) => [
                      ...list,
                      { key: newKey(), countryCode: code, cities: [] },
                    ]);
                    setDayOverrides({});
                  }}
                />
              </section>
              <CopyFromTrip />
            </>
          )}

          {step === 1 && (
            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-card">
              <h2 className="text-lg font-semibold">When?</h2>
              {!undated && (
                <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="wiz-start" className="block text-sm font-semibold">
                      First day
                    </label>
                    <input
                      id="wiz-start"
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
                        setDayOverrides({});
                      }}
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="wiz-end" className="block text-sm font-semibold">
                      Last day
                    </label>
                    <input
                      id="wiz-end"
                      type="date"
                      value={endDate}
                      min={startDate || undefined}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        setDayOverrides({});
                      }}
                      className={inputClass}
                    />
                  </div>
                </div>
              )}
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={undated}
                  onChange={(e) => {
                    setUndated(e.target.checked);
                    setDayOverrides({});
                  }}
                  className="size-5 accent-primary"
                />
                Dates not decided yet
              </label>
              {undated && (
                <div className="space-y-1.5">
                  <label htmlFor="wiz-days" className="block text-sm font-semibold">
                    How many days?
                  </label>
                  <input
                    id="wiz-days"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={120}
                    value={undatedDays}
                    onChange={(e) => {
                      setUndatedDays(Math.max(1, Math.min(120, Number(e.target.value) || 1)));
                      setDayOverrides({});
                    }}
                    className={cn(inputClass, "max-w-32")}
                  />
                  <p className="text-xs text-muted-foreground">
                    You can add dates later in the trip settings.
                  </p>
                </div>
              )}

              {dayCount > 0 && stops.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold">Where each day is spent</h3>
                  <p className="text-xs text-muted-foreground">
                    Split evenly to start with. Change any day.
                  </p>
                  <ol className="mt-2 divide-y divide-border rounded-xl border border-border">
                    {dayStops.map((key, i) => (
                      <li key={i} className="flex flex-wrap items-center gap-2 px-3 py-2">
                        <label
                          htmlFor={`wiz-day-${i}`}
                          className="min-w-0 flex-1 basis-32 text-sm font-medium"
                        >
                          {dayName(dates[i] ?? null, i)}
                        </label>
                        {stops.length > 1 ? (
                          <select
                            id={`wiz-day-${i}`}
                            value={key}
                            onChange={(e) =>
                              setDayOverrides((o) => ({ ...o, [i]: e.target.value }))
                            }
                            className={cn(inputClass, "w-auto max-w-full basis-40")}
                          >
                            {stops.map((s) => (
                              <option key={s.key} value={s.key}>
                                {flagEmoji(s.countryCode)} {stopLabel(s)}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {flagEmoji(stops[0]!.countryCode)} {stopLabel(stops[0]!)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}

          {step === 2 && (
            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-card">
              <h2 className="text-lg font-semibold">Who and how</h2>
              <div className="space-y-1.5">
                <label htmlFor="wiz-title" className="block text-sm font-semibold">
                  Trip name
                </label>
                <input
                  id="wiz-title"
                  value={shownTitle}
                  maxLength={120}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="wiz-travellers" className="block text-sm font-semibold">
                    Travellers
                  </label>
                  <input
                    id="wiz-travellers"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    value={travellers}
                    onChange={(e) =>
                      setTravellers(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                    }
                    className={inputClass}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="wiz-currency" className="block text-sm font-semibold">
                    Trip currency
                  </label>
                  <select
                    id="wiz-currency"
                    value={shownCurrency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className={inputClass}
                  >
                    {currencyOptions().map((code) => (
                      <option key={code} value={code}>
                        {code} · {currencyName(code)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                We&apos;ll start a shared packing list for you. Edit it any time under More →
                Checklist.
              </p>
            </section>
          )}

          {showProblems && stepProblems[step]!.length > 0 && (
            <ul
              role="alert"
              className="space-y-1 rounded-xl bg-clay-soft px-4 py-3 text-sm text-clay"
            >
              {stepProblems[step]!.map((p) => (
                <li key={p}>{PROBLEM_TEXT[p]}</li>
              ))}
            </ul>
          )}

          <div className="flex gap-3">
            {step > 0 && (
              <button
                type="button"
                className={cn(secondaryButton, "flex-1 sm:flex-none")}
                onClick={() => {
                  setShowProblems(false);
                  setStep((s) => s - 1);
                }}
              >
                Back
              </button>
            )}
            {step < 2 ? (
              <button
                type="button"
                className={cn(primaryButton, "flex-1 sm:flex-none")}
                onClick={next}
              >
                Next
              </button>
            ) : (
              <button
                type="button"
                className={cn(primaryButton, "flex-1 sm:flex-none")}
                onClick={() => void create()}
                disabled={busy}
              >
                {busy ? "Creating…" : "Create trip"}
              </button>
            )}
          </div>
        </div>

        <aside
          aria-label="Trip summary"
          className="hidden h-fit rounded-2xl bg-primary p-5 text-primary-foreground sm:block"
        >
          <p className="text-xs font-semibold uppercase tracking-wide opacity-70">Summary</p>
          <p className="mt-2 font-display text-2xl font-semibold leading-tight">
            {shownTitle || "Your new trip"}
          </p>
          <p className="mt-1 text-2xl" aria-hidden>
            {countries.map((c) => flagEmoji(c.countryCode)).join(" ")}
          </p>
          <dl className="mt-4 space-y-2 text-sm">
            <div>
              <dt className="opacity-70">Stops</dt>
              <dd>{stops.length ? stops.map(stopLabel).join(" → ") : "None yet"}</dd>
            </div>
            <div>
              <dt className="opacity-70">When</dt>
              <dd>
                {undated
                  ? `${undatedDays} day${undatedDays === 1 ? "" : "s"}, dates not set`
                  : dates.length
                    ? `${formatDateRange(startDate, endDate)} · ${dates.length} day${dates.length === 1 ? "" : "s"}`
                    : "Not set"}
              </dd>
            </div>
            <div>
              <dt className="opacity-70">Travellers</dt>
              <dd>{travellers}</dd>
            </div>
            <div>
              <dt className="opacity-70">Currency</dt>
              <dd>{shownCurrency}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}

/** Start from a copy of one of your trips instead of a blank one. */
function CopyFromTrip() {
  const trips = useTrips(true);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [source, setSource] = useState("");
  const [busy, setBusy] = useState(false);
  if (!trips.data?.length) return null;

  return (
    <section className="space-y-3 rounded-2xl border border-dashed border-border p-4">
      <h2 className="text-sm font-semibold">Or start from a copy of a trip</h2>
      <p className="text-xs text-muted-foreground">
        Copies the places, days and shared checklist into a new trip that only you own.
      </p>
      <div className="flex flex-col gap-2 min-[420px]:flex-row">
        <label htmlFor="wiz-copy" className="sr-only">
          Trip to copy
        </label>
        <select
          id="wiz-copy"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className={cn(inputClass, "min-[420px]:flex-1")}
        >
          <option value="">Choose a trip…</option>
          {trips.data.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={secondaryButton}
          disabled={!source || busy}
          onClick={async () => {
            setBusy(true);
            try {
              const { id } = await copyTrip(source);
              await queryClient.invalidateQueries({ queryKey: ["trips"] });
              await navigate({ to: "/trips/$tripId", params: { tripId: id } });
            } catch {
              toast.error("Couldn't copy that trip. Check your connection and try again.");
              setBusy(false);
            }
          }}
        >
          <Copy className="size-4" aria-hidden /> {busy ? "Copying…" : "Copy"}
        </button>
      </div>
    </section>
  );
}
