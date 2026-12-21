/** Pure helpers for the new-trip wizard: days from dates, default checklist, the trip bundle. */
import { countryName, essentialsFor } from "@/lib/countries";

export interface WizardCity {
  key: string;
  city: string;
  lat: number | null;
  lng: number | null;
  osmRef: string | null;
}

export interface WizardCountry {
  key: string;
  countryCode: string;
  cities: WizardCity[];
}

/** One stop on the trip: a city, or a whole country when no city was chosen. */
export interface WizardStop {
  key: string;
  countryCode: string;
  city: string | null;
  lat: number | null;
  lng: number | null;
  osmRef: string | null;
}

export function stopsOf(countries: WizardCountry[]): WizardStop[] {
  return countries.flatMap((country): WizardStop[] =>
    country.cities.length
      ? country.cities.map((c) => ({
          key: c.key,
          countryCode: country.countryCode,
          city: c.city,
          lat: c.lat,
          lng: c.lng,
          osmRef: c.osmRef,
        }))
      : [
          {
            key: country.key,
            countryCode: country.countryCode,
            city: null,
            lat: null,
            lng: null,
            osmRef: null,
          },
        ],
  );
}

export function stopLabel(stop: Pick<WizardStop, "countryCode" | "city">): string {
  return stop.city ?? countryName(stop.countryCode);
}

/** Every date from start to end, inclusive (YYYY-MM-DD). Empty when either is missing or reversed. */
export function datesBetween(start: string | null, end: string | null, max = 120): string[] {
  if (!start || !end || end < start) return [];
  const out: string[] = [];
  const date = new Date(`${start}T00:00:00Z`);
  while (out.length < max) {
    const iso = date.toISOString().slice(0, 10);
    if (iso > end) break;
    out.push(iso);
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return out;
}

/** Splits days evenly over the stops, in order: 7 days over 2 cities → 4 + 3. */
export function splitDays(dayCount: number, stopKeys: string[]): string[] {
  if (!stopKeys.length) return [];
  return Array.from(
    { length: dayCount },
    (_, i) => stopKeys[Math.floor((i * stopKeys.length) / dayCount)]!,
  );
}

export function suggestTitle(stops: WizardStop[]): string {
  const labels = [...new Set(stops.map(stopLabel))];
  if (!labels.length) return "";
  if (labels.length <= 3) return labels.join(labels.length === 2 ? " & " : ", ");
  return `${labels.slice(0, 2).join(", ")} & more`;
}

export function defaultChecklist(countryCodes: string[]): { label: string; category: string }[] {
  const plugs = [...new Set(countryCodes.flatMap((c) => essentialsFor(c)?.plugs ?? []))].sort();
  const unknownPlugs = countryCodes.some((c) => !essentialsFor(c));
  const adapter =
    plugs.length && !unknownPlugs
      ? `Plug adapter (Type ${plugs.join("/")})`
      : "Plug adapter (check the plug type)";
  return [
    { label: "Passport", category: "Documents" },
    { label: "Travel insurance details", category: "Documents" },
    { label: "Offline copies of bookings", category: "Documents" },
    { label: "Phone charger and power bank", category: "Electronics" },
    { label: adapter, category: "Electronics" },
    { label: "Personal medicines", category: "Health" },
    { label: "Comfortable walking shoes", category: "Clothing" },
  ];
}

export interface WizardInput {
  countries: WizardCountry[];
  startDate: string | null;
  endDate: string | null;
  /** Without dates: how many undated days to start with. */
  undatedDays: number;
  /** stop key per day, in day order. */
  dayStops: string[];
  title: string;
  travellers: number | null;
  /** The money used in each country, by country code. */
  currencies: Record<string, string>;
}

export type WizardProblem = "no-destination" | "end-before-start" | "no-title" | "too-many-days";

export function checkWizard(input: WizardInput): WizardProblem[] {
  const problems: WizardProblem[] = [];
  if (!input.countries.length) problems.push("no-destination");
  if (input.startDate && input.endDate && input.endDate < input.startDate)
    problems.push("end-before-start");
  if (datesBetween(input.startDate, input.endDate, 200).length > 120)
    problems.push("too-many-days");
  if (!input.title.trim()) problems.push("no-title");
  return problems;
}

export function buildTripBundle(
  input: WizardInput,
  newId: () => string = () => crypto.randomUUID(),
) {
  const stops = stopsOf(input.countries);
  const destinationIds = new Map(stops.map((s) => [s.key, newId()]));
  const dated = datesBetween(input.startDate, input.endDate);
  const dayCount = dated.length || (input.startDate && input.endDate ? 0 : input.undatedDays);
  const assignment =
    input.dayStops.length === dayCount
      ? input.dayStops
      : splitDays(
          dayCount,
          stops.map((s) => s.key),
        );
  const countryCodes = [...new Set(stops.map((s) => s.countryCode))];

  return {
    title: input.title.trim().slice(0, 120),
    startDate: dated.length ? input.startDate : null,
    endDate: dated.length ? input.endDate : null,
    travellers: input.travellers,
    currencies: input.currencies,
    destinations: stops.map((stop, index) => ({
      id: destinationIds.get(stop.key)!,
      countryCode: stop.countryCode,
      city: stop.city,
      lat: stop.lat,
      lng: stop.lng,
      osmRef: stop.osmRef,
      position: index + 1,
    })),
    days: Array.from({ length: dayCount }, (_, index) => ({
      id: newId(),
      date: dated[index] ?? null,
      destinationId: destinationIds.get(assignment[index] ?? "") ?? null,
      position: index + 1,
    })),
    checklist: defaultChecklist(countryCodes).map((item, index) => ({
      id: newId(),
      label: item.label,
      category: item.category,
      done: false,
      position: index + 1,
    })),
  };
}
