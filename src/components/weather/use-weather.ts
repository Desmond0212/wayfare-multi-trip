import { useCallback, useEffect, useState } from "react";
import { getNormals, type Normals } from "@/lib/climate";
import type { Destination } from "@/lib/model";
import { getForecast, type Forecast } from "@/lib/weather";

export interface PlaceWeather {
  forecast: Forecast | null;
  normals: Normals | null;
  loading: boolean;
  /** Asks the service again, for when it couldn't be reached. */
  retry: () => void;
}

/** Live and usual weather for a destination, refreshed when the app comes back to the front. */
export function usePlaceWeather(
  destination: Pick<Destination, "countryCode" | "lat" | "lng"> | null,
  { usual = true }: { usual?: boolean } = {},
): PlaceWeather {
  const countryCode = destination?.countryCode ?? "";
  const lat = destination?.lat ?? null;
  const lng = destination?.lng ?? null;
  const spot = lat === null || lng === null ? null : `${countryCode}:${lat},${lng}`;
  const [found, setFound] = useState<{
    spot: string | null;
    forecast: Forecast | null;
    normals: Normals | null;
    done: boolean;
  }>({ spot: null, forecast: null, normals: null, done: false });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (lat === null || lng === null) return;
    let live = true;
    async function load() {
      const forecast = await getForecast(lat!, lng!);
      if (!live) return;
      setFound((was) => ({
        spot,
        forecast,
        normals: was.spot === spot ? was.normals : null,
        done: !usual || (was.spot === spot && was.normals !== null),
      }));
      if (!usual) return;
      const normals = await getNormals(
        { countryCode, lat: lat!, lng: lng! },
        forecast?.elevation ?? null,
      );
      if (live) setFound({ spot, forecast, normals, done: true });
    }
    void load();
    const again = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", again);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("online", again);
    };
  }, [spot, countryCode, lat, lng, usual, tries]);

  const mine = found.spot === spot ? found : null;
  return {
    forecast: mine?.forecast ?? null,
    normals: mine?.normals ?? null,
    loading: spot !== null && !mine?.done,
    retry: useCallback(() => setTries((n) => n + 1), []),
  };
}
