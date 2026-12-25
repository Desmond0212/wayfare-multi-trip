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
      <p className="flex items-center gap-1.5 text-sm">
        <SkyIcon sky={day.sky} className="size-4" />
        <span>
          {skyLabel(day.sky)}, {Math.round(day.low)}° to {Math.round(day.high)}°C
          {day.chance !== null && `, ${chanceText(day)}`}
          <span className="text-muted-foreground">
            {day.rough && " · rough guide"}
            {saved && ` · ${saved.toLowerCase()}`}
          </span>
        </span>
      </p>
      <WeatherCredit />
    </div>
  );
}

/** Open-Meteo's licence asks for this link next to its figures. */
export function WeatherCredit({ className }: { className?: string }) {
  return (
    <p className={className ?? "text-xs text-muted-foreground"}>
      <ExternalLink
        href={WEATHER_URL}
        variant="plain"
        className="inline min-h-0 text-xs underline [&>svg]:inline [&>svg]:size-3 [&>svg]:align-[-1px]"
      >
        Weather data by Open-Meteo.com
      </ExternalLink>
    </p>
  );
}
