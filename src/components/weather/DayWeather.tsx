import { ExternalLink } from "@/components/ExternalLink";
import { SkyIcon } from "@/components/weather/icons";
import { usePlaceWeather } from "@/components/weather/use-weather";
import type { Destination } from "@/lib/model";
import { WEATHER_URL, chanceText, dateIn, forecastFor, savedText, skyLabel } from "@/lib/weather";

/** The live forecast for one day of the plan. Nothing until the forecast reaches that day. */
export function DayWeather({ date, destination }: { date: string; destination: Destination }) {
  const { forecast } = usePlaceWeather(destination, { usual: false });
  const day = forecast && forecastFor(forecast, date, date, dateIn(forecast.timeZone))[0];
  if (!day) return null;
  const saved = savedText(forecast);
  return (
    <div className="mt-1">
      <p className="flex flex-wrap items-center gap-x-1.5 text-sm">
        <SkyIcon sky={day.sky} className="size-4" />
        <span>
          {skyLabel(day.sky)}, {Math.round(day.low)}° to {Math.round(day.high)}°C
          {day.chance !== null && `, ${chanceText(day)}`}
          <span className="text-muted-foreground">
            {day.rough && " · rough guide"}
            {saved && ` · ${saved.toLowerCase()}`}
          </span>
        </span>
        <WeatherCredit />
      </p>
    </div>
  );
}

/** Open-Meteo's licence asks for a link next to its figures. The rest is on the /sources page. */
export function WeatherCredit() {
  return (
    <ExternalLink
      href={WEATHER_URL}
      variant="plain"
      className="inline min-h-0 shrink-0 text-xs font-normal text-muted-foreground [&>svg]:hidden"
    >
      <span className="sr-only">Weather data by </span>Open-Meteo.com
    </ExternalLink>
  );
}
