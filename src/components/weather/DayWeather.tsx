import { SkyIcon } from "@/components/weather/icons";
import { usePlaceWeather } from "@/components/weather/use-weather";
import type { Destination } from "@/lib/model";
import { dateIn, forecastFor, skyLabel } from "@/lib/weather";

/** The live forecast for one day of the plan. Nothing until the forecast reaches that day. */
export function DayWeather({ date, destination }: { date: string; destination: Destination }) {
  const { forecast } = usePlaceWeather(destination, { usual: false });
  const day = forecast && forecastFor(forecast, date, date, dateIn(forecast.timeZone))[0];
  if (!day) return null;
  return (
    <p className="mt-1 flex items-center gap-1.5 text-sm">
      <SkyIcon sky={day.sky} className="size-4" />
      <span>
        {skyLabel(day.sky)}, {Math.round(day.low)}° to {Math.round(day.high)}°C
        {day.chance !== null && `, ${Math.round(day.chance)}% rain`}
        {day.rough && <span className="text-muted-foreground"> · rough guide</span>}
      </span>
    </p>
  );
}
