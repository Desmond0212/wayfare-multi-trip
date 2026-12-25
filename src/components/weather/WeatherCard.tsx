/**
 * The trip's weather, one part per place still to come: the season (and whether it's changing or
 * rainy), the live forecast once the dates are near enough, what's usual for the dates, and what
 * to pack. A forecast and an average never share a heading: which one it is always shows.
 */
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, ChevronDown, CloudSun, Luggage, Plus, Tornado } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ExternalLink } from "@/components/ExternalLink";
import { useTrip } from "@/components/trip/TripContext";
import { WeatherCredit } from "@/components/weather/DayWeather";
import { SeasonIcon, SkyIcon } from "@/components/weather/icons";
import { usePlaceWeather, type PlaceWeather } from "@/components/weather/use-weather";
import { addDays, dayMonth, longDate, monthName, shortRange } from "@/lib/calendar";
import { daysInMonth, type Normals } from "@/lib/climate";
import { countryName } from "@/lib/countries";
import { packingFor, type PackingItem } from "@/lib/packing";
import { SEASONS_CHECKED } from "@/lib/season-data";
import {
  rainExtremes,
  rainyAnswer,
  seasonsFor,
  spellTiming,
  staySeason,
  usualMonths,
  type PlaceSeasons,
  type RainyAnswer,
  type SeasonChange,
  type Source,
  type Spell,
  type StaySeason,
  type StormZone,
  type UsualMonth,
} from "@/lib/seasons";
import { cn } from "@/lib/utils";
import {
  FORECAST_DAYS,
  chanceText,
  dateIn,
  forecastFor,
  placeStays,
  savedText,
  skyLabel,
  type Forecast,
  type PlaceStay,
} from "@/lib/weather";

const degrees = (value: number) => `${Math.round(value)}°`;
const list = new Intl.ListFormat("en-GB", { type: "conjunction" });
const spellDates = (spell: Spell) => `${dayMonth(spell.from)} to ${dayMonth(spell.to)}`;

export function WeatherCard({ today }: { today: string }) {
  const { trip, tripId } = useTrip();
  const stays = placeStays(trip.trip, trip.destinations, trip.days);
  const ahead = stays.filter((stay) => stay.to >= today);
  if (trip.destinations.length === 0 || (stays.length > 0 && ahead.length === 0)) return null;
  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 shadow-card"
      aria-labelledby="weather-title"
    >
      <h2 id="weather-title" className="flex items-center gap-2 font-display text-lg font-semibold">
        <CloudSun className="size-4 text-primary" aria-hidden /> Weather and season
      </h2>
      {stays.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {trip.canEdit ? (
            <>
              <Link
                to="/trips/$tripId/settings"
                params={{ tripId }}
                className="font-semibold text-primary underline"
              >
                Add your trip dates
              </Link>{" "}
              to see the season, the weather and what to pack.
            </>
          ) : (
            "The season, the weather and what to pack show here once the trip has dates."
          )}
        </p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {ahead.map((stay, index) => (
            <li key={`${stay.destination.id}-${stay.from}`}>
              <StayWeather stay={stay} today={today} startOpen={index === 0} />
            </li>
          ))}
        </ul>
      )}
      {ahead.some((stay) => stay.destination.lat !== null) && (
        <WeatherCredit className="border-t border-border pt-3 text-xs text-muted-foreground" />
      )}
    </section>
  );
}

function StayWeather({
  stay,
  today,
  startOpen,
}: {
  stay: PlaceStay;
  today: string;
  startOpen: boolean;
}) {
  const { trip, tripId } = useTrip();
  const { destination } = stay;
  const name = destination.city ?? countryName(destination.countryCode);
  const [open, setOpen] = useState(startOpen);
  const panel = useId();
  const weather = usePlaceWeather(destination);
  const { forecast, normals } = weather;

  if (destination.lat === null || destination.lng === null)
    return (
      <div className="py-3">
        <h3 className="font-semibold">{name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {trip.canEdit ? (
            <>
              Weather needs a city.{" "}
              <Link
                to="/trips/$tripId/settings"
                params={{ tripId }}
                className="font-semibold text-primary underline"
              >
                Add one in {countryName(destination.countryCode)}
              </Link>{" "}
              in trip settings.
            </>
          ) : (
            "Its weather shows here once the trip names a city."
          )}
        </p>
      </div>
    );

  const spot = {
    countryCode: destination.countryCode,
    lat: destination.lat,
    lng: destination.lng,
  };
  // Days already gone don't matter any more.
  const cityToday = forecast ? dateIn(forecast.timeZone) : today;
  const from = stay.from > cityToday ? stay.from : cityToday;
  const to = stay.to;
  // Already tomorrow there: the phone's date alone still counts this stay.
  if (cityToday > to)
    return (
      <div className="py-3">
        <h3 className="font-semibold">{name}</h3>
        <p className="mt-1 text-sm text-muted-foreground">This stay is over.</p>
      </div>
    );
  const place = seasonsFor(spot, normals);
  const season = place && staySeason(place.seasons, from, to, stay.from);
  const days = forecast ? forecastFor(forecast, from, to, cityToday) : [];
  const months = normals ? usualMonths(normals, from, to) : [];
  const covered = days.length > 0 && days[0]!.date <= from && days.at(-1)!.date >= to;
  // A day or two of forecast doesn't speak for the whole stay; without averages it says how far.
  const live = covered || !months.length;
  const reach = covered ? "forecast" : `forecast to ${shortDate(days.at(-1)?.date ?? to)}`;
  const highs = live ? days.map((d) => d.high) : months.map((m) => m.high);
  const lows = live ? days.map((d) => d.low) : months.map((m) => m.low);
  const change = season?.change ?? null;
  const rainy = place && rainyAnswer(place, from, to, normals?.rain ?? null);
  const storms = place ? stormsDuring(place, from, to) : [];
  // For the closed row, where the season's name alone would hide it: "Summer, in the rainy season".
  const named = [...(season?.seasons ?? []), change?.before, change?.after];
  const alsoRainy = named.some((s) => s?.kind === "rainy")
    ? null
    : rainy?.state === "yes"
      ? "in the rainy season"
      : rainy?.state === "partly"
        ? "partly in the rainy season"
        : null;

  return (
    <div className="@container py-1">
      <h3>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={panel}
          className="flex min-h-16 w-full items-center gap-3 text-left"
        >
          {season?.seasons[0] ? (
            <SeasonBadge season={season} rainy={Boolean(alsoRainy)} />
          ) : (
            <span className="size-10 shrink-0 rounded-full bg-secondary" aria-hidden />
          )}
          {/* On a narrow card the temperatures go below the name, or long names would be split. */}
          <span className="flex min-w-0 flex-1 flex-col gap-x-3 py-1 @min-[18rem]:flex-row @min-[18rem]:items-center">
            <span className="min-w-0 @min-[18rem]:flex-1">
              <span className="block break-words font-semibold">{name}</span>
              <span className="block text-xs text-muted-foreground">
                {shortRange(stay.from, stay.to)}
              </span>
              {season && !open && (
                <span className="block text-xs font-semibold">
                  {change
                    ? `${change.before.name} to ${lowerFirst(change.after.name)}`
                    : list.format(season.seasons.map((s) => s.name))}
                  {alsoRainy && `, ${alsoRainy}`}
                </span>
              )}
            </span>
            {highs.length > 0 && (
              <span className="flex shrink-0 items-baseline gap-x-1.5 @min-[18rem]:block @min-[18rem]:text-right">
                <span className="block font-semibold tabular-nums">
                  {degrees(Math.min(...lows))} to {degrees(Math.max(...highs))}C
                </span>
                <span className="block text-xs text-muted-foreground">
                  {live ? reach : "usually"}
                </span>
              </span>
            )}
          </span>
          <ChevronDown
            className={cn("size-4 shrink-0 text-muted-foreground", open && "rotate-180")}
            aria-hidden
          />
        </button>
      </h3>
      <div id={panel} hidden={!open}>
        {open && (
          <div className="space-y-5 pb-3 pt-1">
            {stay.wholeTrip && (
              <p className="text-xs text-muted-foreground">
                No days are linked to {name} yet, so this covers the whole trip.
              </p>
            )}
            {place && season && (
              <SeasonPart place={place} season={season} rainy={rainy} storms={storms} />
            )}
            <Fetched
              title="Live forecast"
              loading={weather.loading.forecast}
              waiting={`Getting the live weather for ${name}…`}
              problem={`The forecast${normals || weather.loading.normals ? "" : " and the usual weather"} can't be reached right now.`}
              weather={weather}
            >
              {forecast && (
                <ForecastPart
                  name={name}
                  from={from}
                  to={to}
                  days={days}
                  forecast={forecast}
                  cityToday={cityToday}
                />
              )}
            </Fetched>
            {(normals || forecast) && (
              <Fetched
                title="What's usual"
                loading={weather.loading.normals}
                waiting="Looking up what's usual…"
                problem={`${place ? "The" : "The season and the"} usual weather can't be loaded right now.`}
                weather={weather}
              >
                {normals && <UsualPart normals={normals} months={months} />}
              </Fetched>
            )}
            <PackingPart
              items={packingFor({
                forecast: days,
                covered,
                months,
                rainy,
                storms: place
                  ? (stormsDuring(place, from, to)[0]?.name.toLowerCase() ?? null)
                  : null,
              })}
            />
            <Sources place={place} normals={normals} storms={storms} />
          </div>
        )}
      </div>
    </div>
  );
}

const MONTH = new RegExp(`^(${Array.from({ length: 12 }, (_, i) => monthName(i)).join("|")})\\b`);
/** For the middle of a sentence. "UV index" and month names stay as they are. */
const lowerFirst = (text: string) =>
  /^[A-Z][a-z]/.test(text) && !MONTH.test(text)
    ? text.charAt(0).toLowerCase() + text.slice(1)
    : text;

function SeasonBadge({ season, rainy }: { season: StaySeason; rainy: boolean }) {
  const { change } = season;
  const first = change ? change.before.kind : season.seasons[0]!.kind;
  const second = change ? change.after.kind : rainy ? "rainy" : null;
  if (!second) return <SeasonIcon kind={first} />;
  return (
    <span className="relative size-10 shrink-0" aria-hidden>
      <SeasonIcon kind={first} className="size-7 [&>svg]:size-3.5" />
      <SeasonIcon
        kind={second}
        className="absolute bottom-0 right-0 size-7 ring-2 ring-card [&>svg]:size-3.5"
      />
    </span>
  );
}

function stormsDuring(place: PlaceSeasons, from: string, to: string) {
  return place.storms.filter((s) => ["all", "part"].includes(spellTiming(s, from, to).state));
}

function Fact({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      {icon}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        <div className="text-sm text-muted-foreground">{children}</div>
      </div>
    </li>
  );
}

const CHANGE_WHEN: Record<SeasonChange["when"], string> = {
  during: "during your stay",
  soon: "just after your stay, and it can come early",
  just: "just before your stay, and it can come late",
};

function SeasonPart({
  place,
  season,
  rainy,
  storms,
}: {
  place: PlaceSeasons;
  season: StaySeason;
  rainy: RainyAnswer | null;
  storms: StormZone[];
}) {
  const { change } = season;
  // The notes shown with the season itself, so its rain doesn't repeat them.
  const seasons = change ? (change.when === "soon" ? [] : [change.after]) : season.seasons;
  const told = seasons.flatMap((s) => s.note ?? []);
  return (
    <ul className="space-y-3">
      {change ? (
        <Fact
          icon={
            <span className="flex shrink-0 flex-col items-center gap-0.5">
              <SeasonIcon kind={change.before.kind} className="size-8 [&>svg]:size-4" />
              <ArrowRight className="size-3 rotate-90 text-muted-foreground" aria-hidden />
              <SeasonIcon kind={change.after.kind} className="size-8 [&>svg]:size-4" />
            </span>
          }
          title={`Changing season: ${lowerFirst(change.before.name)} to ${lowerFirst(change.after.name)}`}
        >
          <p>
            The change usually comes around {dayMonth(change.date)}, {CHANGE_WHEN[change.when]}.
          </p>
          {change.after.note && told.includes(change.after.note) && (
            <p>
              {change.after.name}: {lowerFirst(change.after.note)}
            </p>
          )}
        </Fact>
      ) : (
        season.seasons.map((s) => (
          <Fact key={s.from} icon={<SeasonIcon kind={s.kind} />} title={s.name}>
            {place.seasons.length > 1 && <p>{seasonDates(place, s.from)}</p>}
            {s.note && <p>{s.note}</p>}
          </Fact>
        ))
      )}
      {rainy && !isRainyAlready(rainy, season) && <RainyFact rainy={rainy} told={told} />}
      {storms.map((storm) => (
        <Fact
          key={storm.name + storm.from}
          icon={
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-clay-soft text-clay">
              <Tornado className="size-5" aria-hidden />
            </span>
          }
          title={storm.name}
        >
          <p>
            Usually {spellDates(storm)}
            {storm.peak && `, most often ${storm.peak}`}. Most days are fine, but a storm can stop
            flights and boats.
          </p>
          {storm.note && <p>{storm.note}</p>}
        </Fact>
      ))}
    </ul>
  );
}

/** "Usually 1 May to 31 October here." */
function seasonDates(place: PlaceSeasons, from: string): string {
  const index = place.seasons.findIndex((s) => s.from === from);
  const next = place.seasons[(index + 1) % place.seasons.length]!;
  return `Usually ${dayMonth(from)} to ${dayMonth(addDays(`2027-${next.from}`, -1).slice(5))} here.`;
}

/** The season itself already says it's the rainy one, with its dates. */
function isRainyAlready(rainy: RainyAnswer, season: StaySeason): boolean {
  if (rainy.state === season.seasons[0]?.kind) return true;
  return rainy.state === "yes" && !season.change && season.seasons.every((s) => s.kind === "rainy");
}

function RainyFact({ rainy, told }: { rainy: RainyAnswer; told: string[] }) {
  switch (rainy.state) {
    case "always-wet":
      return null;
    case "always-dry":
      return (
        <Fact icon={<SeasonIcon kind="always-dry" />} title="No rainy season here">
          <p>There&apos;s little rain at any time of year.</p>
        </Fact>
      );
    case "even":
      return (
        <Fact icon={<SeasonIcon kind="drier" />} title="No rainy season here">
          <p>Rain is spread through the year. See what&apos;s usual below.</p>
        </Fact>
      );
    case "wettest": {
      const title = {
        all: "The wettest time of year",
        part: "Partly in the wettest time of year",
        none: "Not the wettest time of year",
      }[rainy.stay];
      return (
        <Fact
          icon={<SeasonIcon kind={rainy.stay !== "none" ? "rainy" : rainy.dry ? "dry" : "drier"} />}
          title={title}
        >
          <p>Most rain here usually falls in {list.format(rainy.months.map(monthName))}.</p>
        </Fact>
      );
    }
    case "no":
      return (
        <Fact icon={<SeasonIcon kind={rainy.dry ? "dry" : "drier"} />} title="Not the rainy season">
          <p>It&apos;s usually {list.format(rainy.spells.map((s) => spellDates(s)))}.</p>
        </Fact>
      );
    case "still-wet": {
      const months = list.format(rainy.months.map(monthName));
      const one = rainy.months.length === 1;
      return (
        <Fact icon={<SeasonIcon kind="rainy" />} title={`${months} ${one ? "is" : "are"} wet too`}>
          <p>
            The rainy season is usually {list.format(rainy.spells.map((s) => spellDates(s)))}, but{" "}
            {months} usually {one ? "brings" : "bring"} a lot of rain as well.
          </p>
        </Fact>
      );
    }
    default: {
      const names = rainy.spells
        .map((s, i) => (i === 0 ? s.name : lowerFirst(s.name)))
        .join(", then ");
      const title = {
        yes: names,
        partly: `${names} for part of your stay`,
        close: `${names} close to your dates`,
      }[rainy.state];
      return (
        <Fact icon={<SeasonIcon kind="rainy" />} title={title}>
          {rainy.spells.map((spell) => (
            <p key={spell.from}>
              {rainy.spells.length > 1 && `${spell.name}: `}
              {rainy.spells.length > 1 ? "usually" : "Usually"} {spellDates(spell)}
              {spell.peak && `, most rain ${spell.peak}`}.
              {spell.note && !told.includes(spell.note) && ` ${spell.note}`}
            </p>
          ))}
          {rainy.state === "close" && <p>Rain can start early or run late.</p>}
        </Fact>
      );
    }
  }
}

function Heading({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <h4 className="text-sm font-semibold">{children}</h4>
      {aside && <p className="text-xs text-muted-foreground">{aside}</p>}
    </div>
  );
}

/**
 * A part of the card that has to be fetched: its content (`children`), that it's on its way, or
 * that it can't be reached. "Try again" stays put while it tries, and once it has worked the focus
 * moves to what it brought, so nobody using a keyboard or screen reader is left behind.
 */
function Fetched({
  title,
  loading,
  waiting,
  problem,
  weather: { retry, retried },
  children,
}: {
  title: string;
  loading: boolean;
  waiting: string;
  problem: string;
  weather: PlaceWeather;
  children: ReactNode;
}) {
  const part = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  const here = Boolean(children);
  useEffect(() => {
    if (!here || !asked.current) return;
    asked.current = false;
    if (document.activeElement === document.body) part.current?.focus({ preventScroll: true });
  }, [here]);
  if (!here && loading && !retried)
    return <p className="text-sm text-muted-foreground">{waiting}</p>;
  return (
    <div ref={part} role="group" aria-label={title} tabIndex={-1} className="outline-none">
      {here ? (
        children
      ) : (
        <>
          <Heading>{title}</Heading>
          <div className="mt-1 text-sm text-muted-foreground">
            <p role="status">{loading ? "Trying again…" : problem}</p>
            <button
              type="button"
              aria-disabled={loading}
              onClick={() => {
                if (loading) return;
                asked.current = true;
                retry();
              }}
              className="min-h-11 font-semibold text-primary underline aria-disabled:opacity-60"
            >
              Try again
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function updatedText(forecast: Forecast): string {
  const time = new Date(forecast.fetchedAt).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  });
  return savedText(forecast) ?? `Updated ${time}`;
}

function ForecastPart({
  name,
  from,
  to,
  days,
  forecast,
  cityToday,
}: {
  name: string;
  from: string;
  to: string;
  days: ReturnType<typeof forecastFor>;
  forecast: Forecast;
  cityToday: string;
}) {
  const { now } = forecast;
  const fresh = savedText(forecast) === null;
  const firstRough = days.findIndex((d) => d.rough);
  const last = days.at(-1);
  // The day the forecast first reaches the stay.
  const opens = addDays(from, 1 - FORECAST_DAYS);
  return (
    <>
      <Heading aside={updatedText(forecast)}>{fresh ? "Live forecast" : "Saved forecast"}</Heading>
      {now && fresh && (
        <p className="mt-1.5 flex items-center gap-2 text-sm">
          <SkyIcon sky={now.sky} day={now.day} className="size-5" />
          <span>
            Now in {name}: <span className="font-semibold">{degrees(now.temperature)}C</span>,{" "}
            {skyLabel(now.sky, now.day).toLowerCase()}
            {now.feels !== null &&
              Math.abs(now.feels - now.temperature) >= 2 &&
              `, feels like ${degrees(now.feels)}`}
          </span>
        </p>
      )}
      {days.length === 0 ? (
        <p className="mt-1.5 text-sm text-muted-foreground">
          {opens > cityToday
            ? `Forecasts reach ${FORECAST_DAYS} days ahead. Yours starts to show here on ${longDate(opens)}.`
            : "The forecast is just reaching your dates. Look again in a day."}
        </p>
      ) : (
        <>
          <ol
            className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-2"
            tabIndex={0}
            aria-label={`Forecast for ${name}, day by day`}
          >
            {days.map((d) => (
              <li
                key={d.date}
                className={cn(
                  "w-[4.75rem] shrink-0 rounded-xl border px-1.5 py-2 text-center text-xs",
                  d.rough ? "border-dashed border-border" : "border-transparent bg-background",
                )}
              >
                <span className="block font-semibold">{shortDay(d.date)}</span>
                <SkyIcon sky={d.sky} className="mx-auto my-1.5 size-6" />
                <span className="block min-h-8 leading-4">
                  {d.sky === "thunder" ? "Storms" : skyLabel(d.sky)}
                </span>
                <span className="mt-1 block tabular-nums">
                  <span className="font-semibold">{degrees(d.high)}</span>{" "}
                  <span className="text-muted-foreground">{degrees(d.low)}</span>
                </span>
                {d.chance !== null && (
                  <span className="mt-0.5 block text-muted-foreground">{chanceText(d)}</span>
                )}
                {d.rough && <span className="sr-only">Rough guide only</span>}
              </li>
            ))}
          </ol>
          {last && last.date < to && (
            <p className="text-xs text-muted-foreground">
              The forecast reaches {shortDay(last.date)} so far. The rest of your stay follows day
              by day.
            </p>
          )}
          {firstRough >= 0 && (
            <p className="text-xs text-muted-foreground">
              {firstRough === 0
                ? "Over a week ahead, so only a rough guide."
                : `From ${shortDay(days[firstRough]!.date)} it's only a rough guide.`}{" "}
              Forecasts ten days out are right about half the time.
            </p>
          )}
        </>
      )}
    </>
  );
}

/** "9 Jan" */
function shortDate(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** "Fri 12" */
function shortDay(iso: string): string {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function UsualPart({ normals, months }: { normals: Normals; months: UsualMonth[] }) {
  const estimated = normals.source.kind === "estimate";
  return (
    <div>
      <Heading aside={estimated ? "Estimated averages" : "Official averages"}>
        What&apos;s usual
      </Heading>
      <dl className="mt-1.5 space-y-2 text-sm">
        {months.map((m) => (
          <div key={m.month} className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2">
            <dt className="text-muted-foreground">{monthName(m.month)}</dt>
            <dd>
              <span className="font-semibold">
                {degrees(m.low)} to {degrees(m.high)}C
              </span>
              , {rainText(m)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        {list.format(rainExtremes(normals.rain, "wettest").map(monthName))} are usually the wettest
        months, {list.format(rainExtremes(normals.rain, "driest").map(monthName))} the driest.
        {estimated && " Hot afternoons can be a degree or two warmer than this estimate."}
      </p>
    </div>
  );
}

function rainText(m: UsualMonth): string {
  const amount = `${Math.round(m.rain)} mm`;
  const water = m.low <= 0 ? "rain or snow" : "rain";
  if (m.rainDays === null) return `${amount} of ${water} in the month`;
  const days = Math.round(m.rainDays);
  if (days < 1) return `hardly any ${water} (${amount})`;
  return `${water} on ${days} of ${Math.floor(daysInMonth(m.month))} days (${amount})`;
}

function PackingPart({ items }: { items: PackingItem[] }) {
  const { trip, tripId, actions, me } = useTrip();
  // The button goes away once used, so its focus moves on to the link that replaces it.
  const used = useRef(false);
  if (!items.length) return null;
  // Already on a list this person sees, whoever added it.
  const labels = (which: typeof trip.checklist) =>
    new Set(which.map((i) => i.label.trim().toLowerCase()));
  const own = labels(
    trip.checklist.filter((i) => i.ownerUserId === me.user.id || i.ownerUserId === "me"),
  );
  const shared = labels(trip.checklist.filter((i) => i.ownerUserId === null));
  const isOwn = (i: PackingItem) => own.has(i.label.toLowerCase());
  const missing = items.filter((i) => !isOwn(i) && !shared.has(i.label.toLowerCase()));
  const onOwn = items.some(isOwn);
  const addAll = () => {
    used.current = true;
    for (const item of missing)
      actions.addChecklistItem(item.label, { personal: true, category: item.category });
    toast.success(
      `Added ${missing.length} thing${missing.length === 1 ? "" : "s"} to your own checklist`,
    );
  };
  return (
    <div>
      <Heading>What to bring</Heading>
      <ul className="mt-1.5 space-y-1.5 text-sm">
        {items.map((item) => (
          <li key={item.label} className="flex gap-2">
            <Luggage className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>
              {item.label} <span className="text-muted-foreground">· {lowerFirst(item.why)}</span>
            </span>
          </li>
        ))}
      </ul>
      {missing.length > 0 ? (
        <button
          type="button"
          onClick={addAll}
          className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"
        >
          <Plus className="size-4" aria-hidden /> Add to my checklist
        </button>
      ) : (
        <p className="mt-1 flex min-h-11 flex-wrap items-center gap-x-1.5 text-sm">
          <Check className="size-4 text-primary" aria-hidden />{" "}
          {onOwn ? "On your checklist." : "On the trip's shared checklist."}
          <Link
            to="/trips/$tripId/checklist"
            params={{ tripId }}
            search={onOwn ? { list: "mine" } : {}}
            ref={(link: HTMLAnchorElement | null) => {
              if (!link || !used.current) return;
              used.current = false;
              link.focus({ preventScroll: true });
            }}
            className="font-semibold text-primary underline"
          >
            Open it
          </Link>
        </p>
      )}
    </div>
  );
}

const sourceLink =
  "inline min-h-0 text-xs underline [&>svg]:inline [&>svg]:size-3 [&>svg]:align-[-1px]";

function SourceLink({ source, children }: { source: Source; children: ReactNode }) {
  return (
    <>
      <ExternalLink href={source.url} variant="plain" className={sourceLink}>
        {children}
      </ExternalLink>
      {source.size && ` (${source.size})`}
    </>
  );
}

function Sources({
  place,
  normals,
  storms,
}: {
  place: PlaceSeasons | null;
  normals: Normals | null;
  storms: StormZone[];
}) {
  const official = normals?.source.kind === "official" ? normals.source : null;
  const estimate = normals?.source.kind === "estimate" ? normals.source : null;
  return (
    <div className="space-y-1 text-xs text-muted-foreground">
      {estimate && <p>Averages: estimated from Open-Meteo&apos;s {estimate.years} records.</p>}
      {official && (
        <p>
          Averages:{" "}
          <ExternalLink href={official.url} variant="plain" className={sourceLink}>
            {official.service} for {official.city}
            {official.wmo && ", World Weather Information Service"}
          </ExternalLink>
          {official.years && ` (${official.years})`}
          {official.licence && (
            <>
              , under the{" "}
              <ExternalLink href={official.licence.url} variant="plain" className={sourceLink}>
                {official.licence.name}
              </ExternalLink>
            </>
          )}
          .{official.wmo && " The same page has the official forecast, where there is one."}
        </p>
      )}
      {place && (
        <p>
          Seasons:{" "}
          {place.basis.kind === "official" ? (
            <>
              <SourceLink source={place.basis.source}>
                {place.basis.source.name}, for {place.basis.area}
              </SourceLink>
              , checked {SEASONS_CHECKED}
            </>
          ) : place.basis.kind === "calendar" ? (
            "calendar months, as weather services count them"
          ) : (
            "worked out from its usual monthly rain"
          )}
          . Dates are averages: a season can start a week or two either side.
        </p>
      )}
      {[...new Map(storms.map((s) => [s.source.url, s])).values()].map((storm) => (
        <p key={storm.source.url}>
          {storm.name}: <SourceLink source={storm.source}>{storm.source.name}</SourceLink>, checked{" "}
          {SEASONS_CHECKED}.
        </p>
      ))}
    </div>
  );
}
