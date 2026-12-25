/**
 * Which season a stay falls in, whether it's changing, and what that means for rain and storms.
 * Pure rules; the official dates are in `season-data.ts`.
 *
 * Three ways to know a place's seasons, best first:
 * 1. the dates its own weather service publishes (`season-data.ts`);
 * 2. outside the tropics, the calendar seasons weather services use (spring from 1 March in the
 *    north, 1 September in the south);
 * 3. in the rest of the tropics, wet and dry months read from the place's own monthly averages.
 */
import { addDays } from "@/lib/calendar";
import type { Normals } from "@/lib/climate";
import { distanceKm } from "@/lib/places";
import { STORMS, ZONES } from "@/lib/season-data";

export type SeasonKind =
  | "spring"
  | "summer"
  | "autumn"
  | "winter"
  | "rainy"
  /** Rain falls all year, but less in these months. */
  | "drier"
  | "dry"
  | "hot"
  | "cool"
  /** Between two monsoons: hot, with afternoon storms. */
  | "between"
  /** No season to speak of: rain in every month. */
  | "always-wet"
  | "always-dry";

export interface Season {
  kind: SeasonKind;
  name: string;
  /** Usual first day, MM-DD. It lasts until the next one starts. */
  from: string;
  note?: string;
}

/** A named rainy spell or storm season inside the year. */
export interface Spell {
  name: string;
  /** MM-DD, both days included. May run over New Year. */
  from: string;
  to: string;
  /** "August and September" */
  peak?: string;
  note?: string;
}

export interface Source {
  name: string;
  url: string;
  /** "PDF, 153 MB", for a link that would cost someone on mobile data. */
  size?: string;
}

export interface Zone {
  country: string;
  /** "Tokyo and the Kanto region" */
  area: string;
  /** Towns [lat, lng] in it; a place belongs to the zone with the nearest one. None = everywhere. */
  near?: [number, number][];
  /** How far (km) from those towns it reaches, when the country isn't covered in full. */
  within?: number;
  /** "four" = the calendar seasons; "rain" = worked out from the place's own monthly rain. */
  seasons: "four" | "rain" | Season[];
  rains?: Spell[];
  /** Left out when only the calendar says so. */
  source?: Source;
}

export interface StormZone extends Spell {
  countries: string[];
  /** Only near these towns, for countries where storms reach just some coasts. */
  near?: [number, number][];
  /** How far (km) from those towns it reaches; 250 when not given. */
  within?: number;
  source: Source;
}

export interface PlaceSeasons {
  seasons: Season[];
  rains: Spell[];
  storms: StormZone[];
  /** Where the seasons come from: an official zone, the calendar, or the place's own rain. */
  basis: { kind: "official"; area: string; source: Source } | { kind: "calendar" | "rain" };
}

const TROPIC = 23.44;
const STORM_KM = 250;

const FOUR = ["spring", "summer", "autumn", "winter"] as const;
const FOUR_NAMES = { spring: "Spring", summer: "Summer", autumn: "Autumn", winter: "Winter" };

export function fourSeasons(lat: number): Season[] {
  const starts = ["03-01", "06-01", "09-01", "12-01"];
  return starts.map((from, i) => {
    const kind = FOUR[(i + (lat < 0 ? 2 : 0)) % 4]!;
    return { kind, name: FOUR_NAMES[kind], from };
  });
}

/** The usual line for a dry month, in mm. */
const DRY_MONTH = 60;
/** And for a wet one. */
const WET_MONTH = 200;

const monthStart = (month: number) => `${String(month + 1).padStart(2, "0")}-01`;

/**
 * Wet and dry months from a place's averages. A wet month has at least 100 mm and at least three
 * quarters of the average month's rain, or isn't dry and brings more than the average month, as
 * March and November do around Victoria Falls. Places where no month is truly dry, or none is wet, have
 * no seasons to name.
 */
export function rainSeasons(rain: number[]): Season[] {
  const average = rain.reduce((sum, mm) => sum + mm, 0) / 12;
  const max = Math.max(...rain);
  const min = Math.min(...rain);
  if (max < DRY_MONTH) return [{ kind: "always-dry", name: "Dry all year", from: "01-01" }];
  const allYear: Season[] = [{ kind: "always-wet", name: "Rain all year", from: "01-01" }];
  if (min >= 80 || max < min * 2) return allYear;
  const month = (i: number) => (i + 12) % 12;
  const raw = rain.map(
    (mm) =>
      (mm >= Math.min(100, max * 0.6) && mm >= average * 0.75) ||
      (mm >= DRY_MONTH && mm >= average),
  );
  // One odd month isn't a season of its own: first a drier month between two wet ones is counted
  // as wet, then a wet month still on its own is dropped, unless it's the only one there is.
  const filled = raw.map((isWet, i) => isWet || (raw[month(i - 1)]! && raw[month(i + 1)]!));
  const kept = filled.map((isWet, i) => isWet && (filled[month(i - 1)]! || filled[month(i + 1)]!));
  const wet = kept.some(Boolean) ? kept : filled;
  const starts = wet.flatMap((isWet, i) => (isWet === wet[month(i - 1)] ? [] : [i]));
  if (!starts.length) return allYear;
  return starts.map((start, n) => {
    const from = monthStart(start);
    if (wet[start]) return { kind: "rainy", name: "Rainy season", from };
    let total = 0;
    let count = 0;
    for (let i = start; count === 0 || month(i) !== starts[(n + 1) % starts.length]; i++) {
      total += rain[month(i)]!;
      count += 1;
    }
    return total / count < DRY_MONTH
      ? { kind: "dry", name: "Dry season", from }
      : { kind: "drier", name: "Less rainy months", from };
  });
}

/** The wettest or driest three months, wettest or driest first. */
export function rainExtremes(rain: number[], which: "wettest" | "driest"): number[] {
  const sign = which === "wettest" ? -1 : 1;
  return rain
    .map((mm, month) => ({ mm, month }))
    .sort((a, b) => sign * (a.mm - b.mm))
    .slice(0, 3)
    .map((m) => m.month);
}

interface Spot {
  countryCode: string;
  lat: number;
  lng: number;
}

function kmToNearest(spot: Spot, towns: [number, number][]): number {
  return Math.min(...towns.map(([lat, lng]) => distanceKm(spot, { lat, lng })));
}

/** The zone with the nearest town in reach; else the one for the whole country, if there is one. */
export function zoneFor(spot: Spot): Zone | null {
  let best: Zone | null = null;
  let bestKm = Infinity;
  for (const zone of ZONES) {
    if (zone.country !== spot.countryCode || !zone.near) continue;
    const km = kmToNearest(spot, zone.near);
    if (km < bestKm && km <= (zone.within ?? Infinity)) {
      best = zone;
      bestKm = km;
    }
  }
  return best ?? ZONES.find((z) => z.country === spot.countryCode && !z.near) ?? null;
}

/** Null when nothing is known: a tropical place without official dates or averages. */
export function seasonsFor(spot: Spot, normals: Pick<Normals, "rain"> | null): PlaceSeasons | null {
  const storms = STORMS.filter(
    (s) =>
      s.countries.includes(spot.countryCode) &&
      (!s.near || kmToNearest(spot, s.near) <= (s.within ?? STORM_KM)),
  );
  const zone = zoneFor(spot);
  if (zone && zone.seasons !== "rain")
    return {
      seasons: zone.seasons === "four" ? fourSeasons(spot.lat) : zone.seasons,
      rains: zone.rains ?? [],
      storms,
      basis: zone.source
        ? { kind: "official", area: zone.area, source: zone.source }
        : { kind: "calendar" },
    };
  if (!zone && Math.abs(spot.lat) > TROPIC)
    return { seasons: fourSeasons(spot.lat), rains: [], storms, basis: { kind: "calendar" } };
  if (!normals) return null;
  return { seasons: rainSeasons(normals.rain), rains: [], storms, basis: { kind: "rain" } };
}

/** Seasons start within a week or two of their usual day, so this near counts as changing. */
export const CHANGE_DAYS = 14;

export interface SeasonChange {
  /** Whether the usual day falls in the stay, just after it, or just before it. */
  when: "during" | "soon" | "just";
  before: Season;
  after: Season;
  /** The usual first day of the new season. */
  date: string;
}

export interface StaySeason {
  /** The seasons the stay touches, in order. */
  seasons: Season[];
  change: SeasonChange | null;
}

/** The dates, within a few days of the stay, on which each season usually starts. */
function startsAround(seasons: Season[], from: string, to: string) {
  const starts: { date: string; index: number }[] = [];
  for (let year = Number(from.slice(0, 4)) - 1; year <= Number(to.slice(0, 4)) + 1; year++)
    seasons.forEach((s, index) => starts.push({ date: `${year}-${s.from}`, index }));
  return starts.sort((a, b) => a.date.localeCompare(b.date));
}

/** `begin` is the stay's first day, when `from` is today and the stay is already under way. */
export function staySeason(seasons: Season[], from: string, to: string, begin = from): StaySeason {
  const only = seasons[0];
  if (seasons.length < 2) return { seasons: only ? [only] : [], change: null };
  const starts = startsAround(seasons, from, to);
  const firstIndex = starts.findLastIndex((s) => s.date <= from);
  const lastIndex = starts.findLastIndex((s) => s.date <= to);
  const at = (i: number) => seasons[starts[i]!.index]!;
  const touched: Season[] = [];
  for (let i = firstIndex; i <= lastIndex; i++) if (!touched.includes(at(i))) touched.push(at(i));

  const changeAt = (i: number, when: SeasonChange["when"]): SeasonChange => ({
    when,
    before: at(i - 1),
    after: at(i),
    date: starts[i]!.date,
  });
  // Through three seasons or more, the list of them says it better than one change.
  let change: SeasonChange | null = null;
  if (lastIndex > firstIndex + 1) return { seasons: touched, change };
  if (lastIndex > firstIndex) change = changeAt(firstIndex + 1, "during");
  else if (starts[lastIndex + 1]!.date <= addDays(to, CHANGE_DAYS))
    change = changeAt(lastIndex + 1, "soon");
  else if (addDays(starts[firstIndex]!.date, CHANGE_DAYS) > from)
    change = changeAt(firstIndex, starts[firstIndex]!.date >= begin ? "during" : "just");
  return { seasons: touched, change };
}

export type SpellTiming =
  /** Every day of the stay, or only some of them. */
  | { state: "all" | "part"; from: string; to: string }
  /** Within two weeks of the stay: it can come early or end late. */
  | { state: "near"; from: string; to: string }
  | { state: "outside" };

export function spellTiming(
  spell: Pick<Spell, "from" | "to">,
  from: string,
  to: string,
): SpellTiming {
  let near: SpellTiming | null = null;
  for (let year = Number(from.slice(0, 4)) - 1; year <= Number(to.slice(0, 4)); year++) {
    const start = `${year}-${spell.from}`;
    const endYear = spell.to < spell.from ? year + 1 : year;
    // "Until the end of February" includes the 29th.
    const end = spell.to === "02-28" ? addDays(`${endYear}-03-01`, -1) : `${endYear}-${spell.to}`;
    if (start <= from && end >= to) return { state: "all", from: start, to: end };
    if (start <= to && end >= from) return { state: "part", from: start, to: end };
    if (start <= addDays(to, CHANGE_DAYS) && end >= addDays(from, -CHANGE_DAYS))
      near = { state: "near", from: start, to: end };
  }
  return near ?? { state: "outside" };
}

/** The day before MM-DD, in a year without 29 February. */
const dayBefore = (monthDay: string) => addDays(`2027-${monthDay}`, -1).slice(5);

/** Every rainy spell in a place's year: its rainy seasons, back to back ones joined, and named rains. */
export function rainySpells({ seasons, rains }: Pick<PlaceSeasons, "seasons" | "rains">): Spell[] {
  const spells: Spell[] = [];
  const count = seasons.length;
  seasons.forEach((season, i) => {
    if (season.kind !== "rainy" || seasons[(i + count - 1) % count]!.kind === "rainy") return;
    let next = i + 1;
    while (seasons[next % count]!.kind === "rainy") next += 1;
    const joined = next - i > 1;
    spells.push({
      name: joined ? "Rainy season" : season.name,
      from: season.from,
      to: dayBefore(seasons[next % count]!.from),
      ...(!joined && season.note ? { note: season.note } : {}),
    });
  });
  return [...spells, ...rains];
}

export type RainyAnswer =
  /**
   * Rainy spells cover the stay, cover part of it, or come within two weeks of it. More than one
   * when one follows another, like Taiwan's plum rains and summer rains.
   */
  | { state: "yes" | "partly" | "close"; spells: Spell[] }
  /** Not then: `spells` says when it is. `dry` when the dates usually get little rain. */
  | { state: "no"; spells: Spell[]; dry: boolean }
  /** Not then either, but `months` of the stay are among the wettest all the same. */
  | { state: "still-wet"; spells: Spell[]; months: number[] }
  /** No rainy season with dates of its own, but some months get far more rain than others. */
  | { state: "wettest"; months: number[]; stay: "all" | "part" | "none"; dry: boolean }
  /** Much the same rain all year. */
  | { state: "even" }
  /** Rain in every month, or hardly any in any of them. */
  | { state: "always-wet" | "always-dry" };

/** "Is it the rainy season when we're there?" Null when there's nothing to go by. */
export function rainyAnswer(
  place: PlaceSeasons,
  from: string,
  to: string,
  rain: number[] | null,
): RainyAnswer | null {
  const only = place.seasons.length === 1 ? place.seasons[0]!.kind : null;
  if (only === "always-wet" || only === "always-dry") return { state: only };
  const spells = rainySpells(place);
  if (!spells.length) return rain && wettestAnswer(rain, from, to);
  const timed = spells.map((spell) => ({ spell, timing: spellTiming(spell, from, to) }));
  const during = timed.flatMap(({ spell, timing }) =>
    timing.state === "all" || timing.state === "part" ? [{ spell, timing }] : [],
  );
  if (during.length) {
    let dry = from;
    for (const { timing } of [...during].sort((a, b) => a.timing.from.localeCompare(b.timing.from)))
      if (timing.from <= dry && timing.to >= dry) dry = addDays(timing.to, 1);
    return { state: dry > to ? "yes" : "partly", spells: during.map((d) => d.spell) };
  }
  const close = timed.find((t) => t.timing.state === "near");
  if (close) return { state: "close", spells: [close.spell] };
  const stillWet = rain ? wetMonths(rain, spells, from, to) : [];
  return stillWet.length
    ? { state: "still-wet", spells, months: stillWet }
    : { state: "no", spells, dry: isDry(rain, from, to) };
}

function isDry(rain: number[] | null, from: string, to: string): boolean {
  return rain !== null && monthsOf(from, to).every(({ month }) => rain[month]! < DRY_MONTH);
}

/**
 * Months of the stay that get a lot of rain without being in a named season, like Tokyo's October:
 * 200 mm, like Keelung's March, or at least 100 mm and either among the three wettest, well above
 * the average month, or no drier than the rainy season itself can be, like Colombo's April.
 */
function wetMonths(rain: number[], spells: Spell[], from: string, to: string): number[] {
  const wettest = rainExtremes(rain, "wettest");
  const average = rain.reduce((sum, mm) => sum + mm, 0) / 12;
  const inSeason = rain.filter((_, month) => {
    const first = `2027-${monthStart(month)}`;
    const last = addDays(`${month === 11 ? 2028 : 2027}-${monthStart((month + 1) % 12)}`, -1);
    return spells.some((spell) => spellTiming(spell, first, last).state === "all");
  });
  const enough = Math.min(WET_MONTH, 1.2 * average, ...inSeason);
  return monthsOf(from, to)
    .map(({ month }) => month)
    .filter((m) => rain[m]! >= 100 && (wettest.includes(m) || rain[m]! >= enough));
}

/** A year with less rain than this (mm) is a desert's. */
const DESERT = 250;

/** The three wettest months stand out when they bring at least twice the rain of the driest. */
function wettestAnswer(rain: number[], from: string, to: string): RainyAnswer {
  // Not where a few months hold most of it, like Mongolia's July.
  if (rain.reduce((sum, mm) => sum + mm, 0) < DESERT && Math.max(...rain) < DRY_MONTH)
    return { state: "always-dry" };
  const months = rainExtremes(rain, "wettest");
  const total = (list: number[]) => list.reduce((sum, m) => sum + rain[m]!, 0);
  if (total(months) < 2 * total(rainExtremes(rain, "driest"))) return { state: "even" };
  const touched = monthsOf(from, to).map((m) => months.includes(m.month));
  const stay = touched.every(Boolean) ? "all" : touched.some(Boolean) ? "part" : "none";
  return { state: "wettest", months, stay, dry: isDry(rain, from, to) };
}

/** The months a stay touches (0 = January), with its days in each. */
function monthsOf(from: string, to: string): { month: number; days: number }[] {
  const months = new Map<number, number>();
  for (let date = from, n = 0; date <= to && n < 366; date = addDays(date, 1), n++) {
    const month = Number(date.slice(5, 7)) - 1;
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  return [...months].map(([month, days]) => ({ month, days }));
}

export interface UsualMonth {
  /** 0 = January. */
  month: number;
  /** Days of the stay in it. */
  days: number;
  high: number;
  low: number;
  rain: number;
  /** Days with rain in the whole month. */
  rainDays: number | null;
}

/** The averages of each month the stay touches. */
export function usualMonths(normals: Normals, from: string, to: string): UsualMonth[] {
  return monthsOf(from, to).map(({ month, days }) => ({
    month,
    days,
    high: normals.high[month]!,
    low: normals.low[month]!,
    rain: normals.rain[month]!,
    rainDays: normals.rainDays?.[month] ?? null,
  }));
}
