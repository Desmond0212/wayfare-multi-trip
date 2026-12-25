/**
 * One stay's weather put together: its days still to come, the forecast for them, what's usual and
 * the season. The weather card and the packing advice both go by this, so they always agree.
 */
import type { Normals } from "@/lib/climate";
import {
  rainyAnswer,
  seasonsFor,
  spellTiming,
  staySeason,
  usualMonths,
  type PlaceSeasons,
} from "@/lib/seasons";
import { dateIn, forecastFor, type Forecast, type PlaceStay } from "@/lib/weather";

export function stayWeather(
  stay: PlaceStay,
  spot: { countryCode: string; lat: number; lng: number },
  today: string,
  { forecast, normals }: { forecast: Forecast | null; normals: Normals | null },
) {
  // Days already gone don't matter any more.
  const cityToday = forecast ? dateIn(forecast.timeZone) : today;
  const from = stay.from > cityToday ? stay.from : cityToday;
  const to = stay.to;
  const place = seasonsFor(spot, normals);
  const days = forecast ? forecastFor(forecast, from, to, cityToday) : [];
  const months = normals ? usualMonths(normals, from, to) : [];
  return {
    cityToday,
    from,
    to,
    /** Already tomorrow there: the phone's date alone still counts this stay. */
    over: cityToday > to,
    place,
    season: place && staySeason(place.seasons, from, to, stay.from),
    rainy: place && rainyAnswer(place, from, to, normals?.rain ?? null),
    storms: place ? stormsDuring(place, from, to) : [],
    days,
    months,
    /** The forecast has every day that's left of the stay. */
    covered: days.length > 0 && days[0]!.date <= from && days.at(-1)!.date >= to,
  };
}

function stormsDuring(place: PlaceSeasons, from: string, to: string) {
  return place.storms.filter((s) => ["all", "part"].includes(spellTiming(s, from, to).state));
}
