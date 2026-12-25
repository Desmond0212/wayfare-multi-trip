import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { destination } from "@/test/plan-fixtures";
import {
  askOpenMeteo,
  chanceText,
  dateIn,
  daySky,
  forecastFor,
  getForecast,
  parseForecast,
  placeStays,
  savedForecast,
  skyFromCode,
  skyLabel,
  type Forecast,
} from "@/lib/weather";

const HOUR = 3_600_000;
const NOW = Date.UTC(2027, 2, 12, 3);

/** An answer in Open-Meteo's own shape, `count` days from 12 March 2027. */
export function answer(count = 16, extra: Record<string, unknown> = {}) {
  const fill = (value: number) => Array<number>(count).fill(value);
  return {
    elevation: 40,
    timezone: "Asia/Tokyo",
    current: { temperature_2m: 11.4, apparent_temperature: 8.9, weather_code: 0, is_day: 1 },
    daily: {
      time: fill(0).map((_, i) => new Date(NOW + i * 24 * HOUR).toISOString().slice(0, 10)),
      weather_code: fill(3),
      temperature_2m_max: fill(14.6),
      temperature_2m_min: fill(5.2),
      apparent_temperature_max: fill(13),
      apparent_temperature_min: fill(3),
      precipitation_sum: fill(0),
      precipitation_probability_max: fill(10),
      cloud_cover_mean: fill(90),
      uv_index_max: fill(5),
      ...extra,
    },
  };
}
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const at = (lat: number, options = {}) => getForecast(lat, 139.76, { now: NOW, ...options });

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("skies", () => {
  it("reads the service's weather codes", () => {
    const skies = [0, 2, 3, 45, 53, 57, 63, 67, 75, 81, 86, 95, 99].map(skyFromCode);
    expect(skies.join(" ")).toBe(
      "clear partly cloudy fog drizzle sleet rain sleet snow showers snow thunder thunder",
    );
  });
  it("calls a clear sky sunny by day only", () => {
    expect(skyLabel("clear")).toBe("Sunny");
    expect(skyLabel("clear", false)).toBe("Clear");
    expect(skyLabel("rain")).toBe("Rain");
  });
  it("calls the chance snow when it's too cold for rain", () => {
    expect(chanceText({ chance: 31.4, sky: "partly", high: -5 })).toBe("31% snow");
    expect(chanceText({ chance: 60, sky: "snow", high: 2 })).toBe("60% snow");
    expect(chanceText({ chance: 60, sky: "sleet", high: -1 })).toBe("60% rain");
    expect(chanceText({ chance: 5, sky: "clear", high: 12 })).toBe("5% rain");
  });
  it("shows a rainy day only when rain is likely or adds up", () => {
    expect(daySky(63, 80, 6, 90)).toBe("rain");
    expect(daySky(95, 35, 4, 60)).toBe("thunder");
    // A few drops at night: the sky itself.
    expect(daySky(51, 20, 0.1, 15)).toBe("clear");
    expect(daySky(80, 35, 0.2, 50)).toBe("partly");
    expect(daySky(63, 10, 0, null)).toBe("cloudy");
    expect(daySky(63, null, 2, 90)).toBe("rain");
    // One overcast hour in a sunny day, and a day that stays grey.
    expect(daySky(3, 0, 0, 20)).toBe("clear");
    expect(daySky(3, 0, 0, 50)).toBe("partly");
    expect(daySky(3, 0, 0, 90)).toBe("cloudy");
    expect(daySky(3, 0, 0, null)).toBe("cloudy");
    // Morning fog that clears.
    expect(daySky(45, 0, 0, 20)).toBe("clear");
    expect(daySky(2, 0, 0, 90)).toBe("partly");
  });
});

describe("parseForecast", () => {
  it("keeps each day's figures and the city's time zone", () => {
    const forecast = parseForecast(answer(2), NOW)!;
    expect(forecast.timeZone).toBe("Asia/Tokyo");
    expect(forecast.elevation).toBe(40);
    expect(forecast.now).toEqual({ temperature: 11.4, feels: 8.9, sky: "clear", day: true });
    expect(forecast.days[0]).toEqual({
      date: "2027-03-12",
      sky: "cloudy",
      high: 14.6,
      low: 5.2,
      feelsHigh: 13,
      feelsLow: 3,
      chance: 10,
      wet: 0,
      uv: 5,
    });
  });
  it("drops days without a temperature rather than showing 0", () => {
    const forecast = parseForecast(answer(3, { temperature_2m_max: [14, null, 15] }), NOW)!;
    expect(forecast.days.map((d) => d.date)).toEqual(["2027-03-12", "2027-03-14"]);
  });
  it("gives nothing for an answer in another shape", () => {
    expect(parseForecast({}, NOW)).toBeNull();
    expect(parseForecast({ daily: { time: [] } }, NOW)).toBeNull();
  });
});

describe("getForecast", () => {
  it("tells the service a rounded spot and nothing else about the trip", async () => {
    const fetch = vi.fn(async (_url: string) => reply(answer()));
    vi.stubGlobal("fetch", fetch);
    await at(35.681236);
    const url = new URL(fetch.mock.calls[0]![0]);
    expect(url.origin + url.pathname).toBe("https://api.open-meteo.com/v1/forecast");
    expect(url.searchParams.get("latitude")).toBe("35.68");
    expect(url.searchParams.get("longitude")).toBe("139.76");
    expect(url.searchParams.get("forecast_days")).toBe("16");
    expect([...url.searchParams.keys()].sort()).toEqual(
      ["current", "daily", "forecast_days", "latitude", "longitude", "timezone"].sort(),
    );
  });

  it("asks at most hourly, and once for many askers", async () => {
    const fetch = vi.fn(async () => reply(answer()));
    vi.stubGlobal("fetch", fetch);
    await Promise.all([at(35.68), at(35.68), at(35.68)]);
    await at(35.68, { now: NOW + 0.9 * HOUR });
    expect(fetch).toHaveBeenCalledTimes(1);
    await at(35.68, { now: NOW + 1.1 * HOUR });
    expect(fetch).toHaveBeenCalledTimes(2);
    await at(35.68, { now: NOW + 1.2 * HOUR, force: true });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("shows an older copy offline for two days, then nothing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply(answer())),
    );
    await at(35.68);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    );
    expect((await at(35.68, { now: NOW + 47 * HOUR }))?.fetchedAt).toBe(NOW);
    expect(await at(35.68, { now: NOW + 49 * HOUR })).toBeNull();
  });

  it("gives up on a hanging request and shows the saved copy", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply(answer())),
    );
    await at(35.68);
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init?: RequestInit) =>
          new Promise((_, reject) =>
            init?.signal?.addEventListener("abort", () => reject(new Error("stopped"))),
          ),
      ),
    );
    const asked = at(35.68, { now: NOW + 3 * HOUR });
    expect(savedForecast(35.68, 139.76, NOW + 3 * HOUR)?.fetchedAt).toBe(NOW);
    await vi.advanceTimersByTimeAsync(10_000);
    expect((await asked)?.fetchedAt).toBe(NOW);
    vi.useRealTimers();
  });

  it("asks two at a time, with forecasts before anything slower", async () => {
    const order: string[] = [];
    const done: (() => void)[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (url: string) =>
          new Promise<Response>((resolve) => {
            order.push(url);
            done.push(() => resolve(reply({})));
          }),
      ),
    );
    const all = [
      askOpenMeteo("a", 10),
      askOpenMeteo("b", 10),
      askOpenMeteo("history", 30, true),
      askOpenMeteo("c", 10),
    ];
    await vi.waitFor(() => expect(order).toEqual(["a", "b"]));
    done[0]!();
    await vi.waitFor(() => expect(order).toEqual(["a", "b", "c"]));
    done[1]!();
    done[2]!();
    await vi.waitFor(() => expect(order).toEqual(["a", "b", "c", "history"]));
    done[3]!();
    await Promise.all(all);
  });

  it("doesn't take an error or a strange answer for weather", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply({ error: true }, 429)),
    );
    expect(await at(35.68)).toBeNull();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply({ hello: 1 })),
    );
    expect(await at(35.68)).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it("clears out copies of other cities once they're too old to show", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => reply(answer())),
    );
    await at(35.68);
    await at(43.06, { now: NOW + 3 * 24 * HOUR });
    expect(Object.keys(localStorage)).toEqual(["wayfare:weather:43.06,139.76"]);
  });
});

describe("forecastFor", () => {
  const forecast: Forecast = parseForecast(answer(), NOW)!;
  it("gives the stay's days from today on, and marks the far ones", () => {
    const days = forecastFor(forecast, "2027-03-10", "2027-03-20", "2027-03-14");
    expect(days.map((d) => d.date)[0]).toBe("2027-03-14");
    expect(days.at(-1)?.date).toBe("2027-03-20");
    // Fetched on the 12th: the 12th to the 18th are firm.
    expect(days.filter((d) => d.rough).map((d) => d.date)).toEqual(["2027-03-19", "2027-03-20"]);
  });
  it("has nothing for dates it doesn't reach", () => {
    expect(forecastFor(forecast, "2027-05-01", "2027-05-09", "2027-03-12")).toEqual([]);
  });
});

describe("dateIn", () => {
  it("gives the city's own date", () => {
    const late = new Date("2027-03-12T20:00:00Z");
    expect(dateIn("Asia/Tokyo", late)).toBe("2027-03-13");
    expect(dateIn("America/New_York", late)).toBe("2027-03-12");
    expect(dateIn("Not/AZone", late)).toBe("2027-03-12");
  });
});

describe("placeStays", () => {
  const tokyo = { ...destination("t", "JP", "Tokyo"), position: 0 };
  const kyoto = { ...destination("k", "JP", "Kyoto"), position: 1 };
  const trip = { startDate: "2027-03-12", endDate: "2027-03-19" };
  const day = (date: string | null, destinationId: string | null) => ({ date, destinationId });
  const short = (stays: ReturnType<typeof placeStays>) =>
    stays.map((s) => `${s.destination.id} ${s.from.slice(5)} ${s.to.slice(5)}`);

  it("follows the days linked to each place", () => {
    const days = [
      day("2027-03-12", "t"),
      day("2027-03-13", null),
      day("2027-03-14", "t"),
      day("2027-03-15", "k"),
      day("2027-03-16", "t"),
    ];
    expect(short(placeStays(trip, [kyoto, tokyo], days))).toEqual([
      "t 03-12 03-14",
      "k 03-15 03-15",
      "t 03-16 03-19",
    ]);
  });
  it("keeps days without a place with the one before, to the end of the trip", () => {
    const days = [day("2027-03-12", "t"), day("2027-03-13", null), day("2027-03-16", "k")];
    expect(short(placeStays(trip, [tokyo, kyoto], days))).toEqual([
      "t 03-12 03-15",
      "k 03-16 03-19",
    ]);
    // The rest of the trip may be meant for a place that has no days yet.
    const osaka = { ...destination("o", "JP", "Osaka"), position: 2 };
    expect(short(placeStays(trip, [tokyo, kyoto, osaka], days))).toEqual([
      "t 03-12 03-15",
      "k 03-16 03-16",
      "o 03-12 03-19",
    ]);
  });
  it("uses the whole trip for one place, and for a place without days", () => {
    expect(placeStays(trip, [tokyo], [])).toEqual([
      { destination: tokyo, from: "2027-03-12", to: "2027-03-19", wholeTrip: false },
    ]);
    const stays = placeStays(trip, [tokyo, kyoto], [day("2027-03-12", "t")]);
    expect(stays.map((s) => [s.destination.id, s.wholeTrip])).toEqual([
      ["t", false],
      ["k", true],
    ]);
  });
  it("is empty without dates", () => {
    expect(placeStays({ startDate: null, endDate: null }, [tokyo], [])).toEqual([]);
    expect(placeStays(null, [tokyo], [day(null, "t")])).toEqual([]);
  });
});
