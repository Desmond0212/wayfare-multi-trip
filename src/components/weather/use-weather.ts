import { useCallback, useEffect, useState } from "react";
import { getNormals, savedNormals, type Normals } from "@/lib/climate";
import type { Destination } from "@/lib/model";
import { getForecast, savedForecast, type Forecast } from "@/lib/weather";

export interface PlaceWeather {
  forecast: Forecast | null;
  normals: Normals | null;
  /** Still asking for what isn't here yet. */
  loading: { forecast: boolean; normals: boolean };
  /** Asks again, for when something couldn't be reached. */
  retry: () => void;
  /** It has been asked for again at least once. */
  retried: boolean;
}

interface Found {
  spot: string | null;
  forecast: Forecast | null;
  normals: Normals | null;
  forecastDone: boolean;
  normalsDone: boolean;
}
/** How often an app left open looks again; the service itself is asked once an hour at most. */
const LOOK_AGAIN = 15 * 60_000;
const NOTHING = { forecast: null, normals: null, forecastDone: false, normalsDone: false };

/**
 * Live and usual weather for a destination. What the device has shows at once; the newest replaces
 * it when it arrives, again when the app comes back to the front, and now and then while it's open.
 */
export function usePlaceWeather(
  destination: Pick<Destination, "countryCode" | "lat" | "lng"> | null,
  { usual = true }: { usual?: boolean } = {},
): PlaceWeather {
  const countryCode = destination?.countryCode ?? "";
  const lat = destination?.lat ?? null;
  const lng = destination?.lng ?? null;
  const spot = lat === null || lng === null ? null : `${countryCode}:${lat},${lng}`;
  const [found, setFound] = useState<Found>({ spot: null, ...NOTHING });
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (lat === null || lng === null) return;
    const at = { countryCode, lat, lng };
    let live = true;
    const add = (part: Partial<Found>) => {
      if (live) setFound((was) => ({ ...(was.spot === spot ? was : NOTHING), ...part, spot }));
    };
    async function load() {
      const saved = savedForecast(at.lat, at.lng);
      const normals = usual ? savedNormals(at.lat, at.lng) : null;
      add({ ...(saved && { forecast: saved }), ...(normals && { normals }) });
      const asked = getForecast(at.lat, at.lng).then((forecast) => {
        add({ forecast, forecastDone: true });
        return forecast;
      });
      if (!usual) return;
      // The city's height comes with its forecast, and decides which averages fit.
      const height = (saved ?? (await asked))?.elevation ?? null;
      add({ normals: await getNormals(at, height), normalsDone: true });
    }
    void load();
    const again = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("online", again);
    const timer = setInterval(again, LOOK_AGAIN);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("online", again);
    };
  }, [spot, countryCode, lat, lng, usual, tries]);

  const mine = found.spot === spot ? found : NOTHING;
  return {
    forecast: mine.forecast,
    normals: mine.normals,
    loading: {
      forecast: spot !== null && !mine.forecastDone,
      normals: spot !== null && !mine.normalsDone,
    },
    retry: useCallback(() => {
      setFound((was) => ({ ...was, forecastDone: false, normalsDone: false }));
      setTries((n) => n + 1);
    }, []),
    retried: tries > 0,
  };
}
