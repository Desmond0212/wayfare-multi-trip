/** Where the weather, seasons, routes and timetables come from. Kept off the weather card, which only has room for figures. */
import {
  createFileRoute,
  Link,
  useCanGoBack,
  useHydrated,
  useRouter,
} from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { ExternalLink } from "@/components/ExternalLink";
import { CLIMATE_URL } from "@/lib/climate";
import { countryName, flagEmoji } from "@/lib/countries";
import { SEASONS_CHECKED, STORMS, ZONES } from "@/lib/season-data";
import type { Source } from "@/lib/seasons";
import { TRANSIT_SOURCES_URL } from "@/lib/transit";
import { WEATHER_URL } from "@/lib/weather";

export const Route = createFileRoute("/sources")({
  head: () => ({ meta: [{ title: "Sources · Wayfare" }] }),
  component: Sources,
});

interface Entry {
  /** "Kerala", "typhoon season" */
  covers: string[];
  source: Source;
}

/** Each country's sources, one line per page however many areas it covers. */
function byCountry(): { country: string; code: string; entries: Entry[] }[] {
  const countries = new Map<string, Map<string, Entry>>();
  const add = (code: string, covers: string, source: Source) => {
    const entries = countries.get(code) ?? new Map<string, Entry>();
    countries.set(code, entries);
    const entry = entries.get(source.url) ?? { covers: [], source };
    entries.set(source.url, entry);
    if (!entry.covers.includes(covers)) entry.covers.push(covers);
  };
  for (const zone of ZONES) if (zone.source) add(zone.country, zone.area, zone.source);
  for (const storm of STORMS)
    for (const code of storm.countries) add(code, storm.name.toLowerCase(), storm.source);
  return [...countries]
    .map(([code, entries]) => ({
      code,
      country: countryName(code),
      entries: [...entries.values()],
    }))
    .sort((a, b) => a.country.localeCompare(b.country));
}

const back = "inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground";
const link =
  "inline min-h-0 text-[length:inherit] underline [&>svg]:inline [&>svg]:size-3 [&>svg]:align-[-1px]";

function Sources() {
  // Browsers and the server don't name every country the same, so the list waits for the browser.
  const hydrated = useHydrated();
  // Back to the trip it was opened from, when there is one.
  const router = useRouter();
  const canGoBack = useCanGoBack();
  return (
    <div className="px-5 pb-12 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      {canGoBack ? (
        <button type="button" onClick={() => router.history.back()} className={back}>
          <ArrowLeft className="size-4" aria-hidden /> Back
        </button>
      ) : (
        <Link to="/" className={back}>
          <ArrowLeft className="size-4" aria-hidden /> Wayfare
        </Link>
      )}
      <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">Sources</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Where the weather, the seasons and the travel times come from.
      </p>

      <div className="mt-6 space-y-6 text-[15px] leading-relaxed">
        <Part title="Live forecast">
          <p>
            Weather data by{" "}
            <ExternalLink href={WEATHER_URL} variant="plain" className={link}>
              Open-Meteo.com
            </ExternalLink>
            , under{" "}
            <ExternalLink
              href="https://creativecommons.org/licenses/by/4.0/"
              variant="plain"
              className={link}
            >
              CC BY 4.0
            </ExternalLink>
            . Wayfare asks again every hour while you&apos;re using it, and shows all figures
            rounded.
          </p>
        </Part>

        <Part title="What's usual">
          <p>
            <strong>Official averages</strong> are from the World Meteorological Organization&apos;s{" "}
            <ExternalLink href={CLIMATE_URL} variant="plain" className={link}>
              World Weather Information Service
            </ExternalLink>
            , where each country&apos;s national weather service publishes the averages for its own
            cities.
          </p>
          <p>
            <strong>Averages for Taiwan:</strong> Central Weather Administration, 2024,{" "}
            <ExternalLink
              href="https://data.gov.tw/en/datasets/9208"
              variant="plain"
              className={link}
            >
              Monthly average - Ground station data (C-B0027-001)
            </ExternalLink>
            . The Open Data is made available to the public under the{" "}
            <ExternalLink href="https://data.gov.tw/license" variant="plain" className={link}>
              Open Government Data License
            </ExternalLink>
            , User can make use of it when complying to the condition and obligation of its terms.
          </p>
          <p>
            <strong>Estimated averages</strong> are worked out from Open-Meteo&apos;s records of the
            last ten years, for places without an official city nearby at about the same height.
          </p>
        </Part>

        <Part title="Getting around">
          <p>
            <strong>Trains and buses:</strong>{" "}
            <ExternalLink href={TRANSIT_SOURCES_URL} variant="plain" className={link}>
              Transitous
            </ExternalLink>
            , run by volunteers from the timetables that operators publish. Its page lists every
            one, with its licence. Timetables come out only a few weeks ahead, so for a later day
            Wayfare shows the same weekday soon, and says so. In mainland China, Singapore, Vietnam,
            the Philippines, India and the United Arab Emirates there is none good enough to show.
          </p>
          <p>
            <strong>Walking and driving:</strong>{" "}
            <ExternalLink
              href="https://routing.openstreetmap.de/about.html"
              variant="plain"
              className={link}
            >
              routing.openstreetmap.de
            </ExternalLink>
            , run by FOSSGIS with OSRM on OpenStreetMap data. It knows no traffic, so Wayfare turns
            its driving times into a rough range of its own. A path missing or wrong? You can{" "}
            <ExternalLink
              href="https://www.openstreetmap.org/fixthemap"
              variant="plain"
              className={link}
            >
              help fix the map
            </ExternalLink>
            .
          </p>
        </Part>

        <Part title="Seasons">
          <p>
            Dates are averages: a season can start a week or two either side. Where no official
            dates are listed below, Wayfare uses the calendar seasons, or works out the rainy months
            from the place&apos;s usual rain. The pages below were checked in {SEASONS_CHECKED}.
          </p>
          <dl className="space-y-3 text-sm">
            {(hydrated ? byCountry() : []).map(({ code, country, entries }) => (
              <div key={code}>
                <dt className="font-semibold">
                  <span aria-hidden>{flagEmoji(code)}</span> {country}
                </dt>
                {entries.map(({ covers, source }) => (
                  <dd key={source.url} className="text-muted-foreground">
                    <ExternalLink href={source.url} variant="plain" className={link}>
                      {source.name}
                    </ExternalLink>
                    {source.size && ` (${source.size})`}
                    {": "}
                    {covers.join("; ")}
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        </Part>
      </div>
    </div>
  );
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
