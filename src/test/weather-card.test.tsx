import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DayWeather } from "@/components/weather/DayWeather";
import { TripProvider, useTrip } from "@/components/trip/TripContext";
import { WeatherCard } from "@/components/weather/WeatherCard";
import type { Destination } from "@/lib/model";
import { day, destination, renderInTrip, snapshot } from "@/test/plan-fixtures";

const at = (id: string, code: string, city: string, lat: number, lng: number, position = 0) =>
  ({ ...destination(id, code, city), lat, lng, position }) satisfies Destination;
const TOKYO = at("dest-1", "JP", "Tokyo", 35.68, 139.76);
const HANOI = at("dest-2", "VN", "Hanoi", 21.03, 105.85, 1);

const twelve = (value: number) => Array<number>(12).fill(value);
const averages = {
  service: { name: "Official Weather Service" },
  cities: [TOKYO, HANOI].map((d, i) => ({
    id: i + 1,
    name: d.city,
    lat: d.lat,
    lng: d.lng,
    elevation: 10,
    years: "1991-2020",
    high: [10, 11, 14, 19, 24, 26, 30, 31, 28, 22, 17, 12],
    low: [1, 2, 5, 10, 15, 19, 23, 24, 21, 15, 9, 4],
    rain: [60, 57, 116, 134, 140, 168, 156, 155, 225, 235, 96, 58],
    rainDays: twelve(9.3),
  })),
};

/** The service's answer for 16 days from `today`. */
function forecast(today: string, timezone = "Asia/Tokyo") {
  const start = Date.parse(`${today}T00:00:00Z`);
  const fill = (value: number) => Array<number>(16).fill(value);
  return {
    elevation: 40,
    timezone,
    current: { temperature_2m: 11.4, apparent_temperature: 8.9, weather_code: 2, is_day: 1 },
    daily: {
      time: fill(0).map((_, i) => new Date(start + i * 86_400_000).toISOString().slice(0, 10)),
      weather_code: [63, ...fill(0).slice(1)],
      temperature_2m_max: fill(14.6),
      temperature_2m_min: fill(5.2),
      precipitation_sum: [8, ...fill(0).slice(1)],
      precipitation_probability_max: [90, ...fill(5).slice(1)],
      cloud_cover_mean: fill(20),
      uv_index_max: fill(5),
    },
  };
}

let online = true;
beforeEach(() => {
  online = true;
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (!online) throw new TypeError("offline");
      return Response.json(
        url.startsWith("/climate/") ? averages : forecast(new Date().toISOString().slice(0, 10)),
      );
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The card on `today`, for a trip with these dates. */
function show(
  today: string,
  extra: Parameters<typeof snapshot>[0] = {},
  dates: [string | null, string | null] = ["2027-03-12", "2027-03-19"],
) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${today}T03:00:00Z`) });
  const base = snapshot({ destinations: [TOKYO], ...extra });
  const trip = { ...base, trip: { ...base.trip!, startDate: dates[0], endDate: dates[1] } };
  const { element, value } = renderInTrip(
    () => (
      <>
        <WeatherCard today={today} />
        <p>Rest of the page</p>
      </>
    ),
    trip,
  );
  render(element);
  return { actions: value.actions };
}
const card = () => screen.findByRole("region", { name: "Weather and season" });

describe("WeatherCard", () => {
  it("tells a far-off trip its season and what's usual, and when the forecast opens", async () => {
    show("2026-12-25");
    const region = await card();
    expect(await within(region).findByText("Official averages")).toBeInTheDocument();
    expect(region).toHaveTextContent("Changing season: winter to spring");
    expect(region).toHaveTextContent(
      "The change usually comes around 1 March, just before your stay, and it can come late.",
    );
    expect(region).toHaveTextContent("Not the rainy season");
    expect(region).toHaveTextContent("It's usually 7 June to 19 July.");
    expect(region).toHaveTextContent("March5° to 14°C, rain on 9 of 31 days (116 mm)");
    expect(region).toHaveTextContent("Yours starts to show here on Thu, 25 Feb 2027.");
    expect(region).toHaveTextContent("5° to 14°Cusually");
    expect(within(region).queryByRole("list", { name: /Forecast for/ })).toBeNull();
    expect(
      within(region).getByRole("link", { name: /Weather data by Open-Meteo.com/ }),
    ).toHaveAttribute("href", "https://open-meteo.com/");
    expect(
      within(region).getByRole("link", { name: /Official Weather Service for Tokyo/ }),
    ).toHaveAttribute("href", "https://worldweather.wmo.int/en/city.html?cityId=1");
  });

  it("shows the live forecast for the stay's days, and marks the far ones", async () => {
    show("2027-03-10");
    const days = await screen.findByRole("list", { name: "Forecast for Tokyo, day by day" });
    const items = within(days).getAllByRole("listitem");
    expect(items).toHaveLength(8);
    expect(items[0]).toHaveTextContent("Fri 12Sunny15° 5°5% rain");
    // Fetched on the 10th: firm until the 16th.
    expect(items.map((i) => i.textContent!.includes("Rough guide only"))).toEqual([
      ...Array<boolean>(5).fill(false),
      ...Array<boolean>(3).fill(true),
    ]);
    const region = await card();
    expect(region).toHaveTextContent("From Wed 17 it's only a rough guide.");
    expect(region).toHaveTextContent("Now in Tokyo: 11°C, partly cloudy, feels like 9°");
    expect(region).toHaveTextContent("5° to 15°Cforecast");
  });

  it("answers for the rainy season", async () => {
    show("2027-01-05", {}, ["2027-06-20", "2027-06-27"]);
    const region = await card();
    expect(region).toHaveTextContent("SummerUsually 1 June to 31 August here.");
    expect(region).toHaveTextContent("Rainy season (tsuyu)Usually 7 June to 19 July");
    expect(await within(region).findByText(/your dates are in the rainy season/)).toBeVisible();
  });

  it("doesn't call a very wet month dry because it's outside the rainy season", async () => {
    show("2027-01-05", {}, ["2027-10-08", "2027-10-16"]);
    const region = await card();
    await within(region).findByText("Official averages");
    expect(region).toHaveTextContent(
      "October is wet tooThe rainy season is usually 7 June to 19 July, but October usually brings a lot of rain as well.",
    );
    expect(region).not.toHaveTextContent("Not the rainy season");
  });

  it("names the rainy season on a closed place too", async () => {
    show(
      "2027-01-05",
      {
        destinations: [
          { ...HANOI, position: 0 },
          { ...TOKYO, position: 1 },
        ],
        days: [
          day("d1", 0, { date: "2027-06-10", destinationId: "dest-2" }),
          day("d2", 1, { date: "2027-06-20", destinationId: "dest-1" }),
        ],
      },
      ["2027-06-10", "2027-06-27"],
    );
    const region = await card();
    expect(within(region).getByRole("button", { name: /Tokyo/ })).toHaveTextContent(
      "Tokyo20 – 27 Jun 2027Summer, in the rainy season",
    );
    // Hanoi's own season already says it.
    fireEvent.click(within(region).getByRole("button", { name: /Hanoi/ }));
    const hanoi = within(region).getByRole("button", { name: /Hanoi/ });
    expect(hanoi).toHaveTextContent("Rainy season");
    expect(hanoi).not.toHaveTextContent("in the rainy season");
  });

  it("doesn't let a day or two of forecast speak for a long stay", async () => {
    show("2027-03-01", {}, ["2027-03-15", "2027-03-30"]);
    const region = await card();
    await within(region).findByText("Official averages");
    expect(within(region).getByRole("button", { name: /Tokyo/ })).toHaveTextContent(
      "5° to 14°Cusually",
    );
    expect(region).toHaveTextContent("The forecast reaches Tue 16 so far.");
  });

  it("shows an old copy as saved, without calling it the weather now", async () => {
    show("2027-03-10");
    await screen.findByRole("list", { name: /Forecast for Tokyo/ });
    cleanup();
    online = false;
    show("2027-03-11");
    const region = await card();
    expect(region).toHaveTextContent("Saved forecastSaved 24 hours ago");
    expect(region).not.toHaveTextContent("Now in Tokyo");
    expect(within(region).getByRole("list", { name: /Forecast for Tokyo/ })).toBeVisible();
  });

  it("calls snow snow", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith("/climate/"))
          return Response.json({
            ...averages,
            cities: averages.cities.map((c) => ({ ...c, high: twelve(0), low: twelve(-6) })),
          });
        const answer = forecast(new Date().toISOString().slice(0, 10));
        const fill = (value: number) => Array<number>(16).fill(value);
        return Response.json({
          ...answer,
          daily: {
            ...answer.daily,
            weather_code: fill(75),
            precipitation_probability_max: fill(90),
            temperature_2m_max: fill(-1),
            temperature_2m_min: fill(-7),
          },
        });
      }),
    );
    show("2027-03-10");
    const region = await card();
    const [first] = within(
      await within(region).findByRole("list", { name: /Forecast for Tokyo/ }),
    ).getAllByRole("listitem");
    expect(first).toHaveTextContent("Fri 12Snow-1° -7°90% snow");
    expect(await within(region).findByText("Official averages")).toBeVisible();
    expect(region).toHaveTextContent("rain or snow on 9 of 31 days");
    expect(region).not.toHaveTextContent("mbrella");
  });

  it("says so when the usual weather can't be loaded, and tries again", async () => {
    let refuse = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (!url.startsWith("/climate/"))
          return Response.json(forecast(new Date().toISOString().slice(0, 10)));
        return refuse ? new Response("", { status: 503 }) : Response.json(averages);
      }),
    );
    show("2027-01-05");
    const region = await card();
    expect(
      await within(region).findByText(/The usual weather can't be loaded right now/),
    ).toBeVisible();
    refuse = false;
    const retry = within(region).getByRole("button", { name: "Try again" });
    retry.focus();
    fireEvent.click(retry);
    // It stays where it is while it tries, and says so.
    expect(retry).toHaveFocus();
    expect(within(region).getByRole("status")).toHaveTextContent("Trying again…");
    expect(await within(region).findByText("Official averages")).toBeVisible();
    expect(within(region).getByRole("group", { name: "What's usual" })).toHaveFocus();
  });

  it("says how far a forecast reaches when there's nothing usual to go by", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) =>
        url.startsWith("/climate/")
          ? new Response("", { status: 503 })
          : Response.json(forecast(new Date().toISOString().slice(0, 10))),
      ),
    );
    show("2027-03-01", {}, ["2027-03-15", "2027-03-30"]);
    const region = await card();
    await within(region).findByRole("list", { name: /Forecast for Tokyo/ });
    expect(within(region).getByRole("button", { name: /Tokyo/ })).toHaveTextContent(
      "5° to 15°Cforecast to 16 Mar",
    );
  });

  it("keeps what's on screen when the phone's storage is full and the connection goes", async () => {
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    // A spot no other test uses: this one's copies stay in memory.
    show("2027-03-10", { destinations: [at("dest-9", "JP", "Tokyo", 35.6, 139.7)] });
    const region = await card();
    await within(region).findByText("Official averages");
    online = false;
    vi.setSystemTime(new Date("2027-03-10T05:30:00Z"));
    fireEvent(document, new Event("visibilitychange"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(within(region).getByRole("list", { name: /Forecast for Tokyo/ })).toBeVisible();
    expect(within(region).getByText("Official averages")).toBeVisible();
    full.mockRestore();
  });

  it("looks again while it stays open", async () => {
    const every = vi.spyOn(globalThis, "setInterval");
    show("2027-03-10");
    const region = await card();
    await within(region).findByText("Updated", { exact: false });
    const tick = every.mock.calls.find(([, ms]) => ms === 15 * 60_000)![0] as () => void;
    every.mockRestore();
    const asked = vi.mocked(fetch).mock.calls.length;
    vi.setSystemTime(new Date("2027-03-10T05:30:00Z"));
    tick();
    await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBe(asked + 1));
    await vi.waitFor(() => expect(region).toHaveTextContent("Now in Tokyo"));
    expect(region).not.toHaveTextContent("Saved");
  });

  it("closes a stay that's already over in the city itself", async () => {
    show("2027-03-19");
    await screen.findByRole("list", { name: /Forecast for Tokyo/ });
    cleanup();
    // Still the 19th on the phone, already the 20th in Tokyo.
    vi.setSystemTime(new Date("2027-03-19T18:00:00Z"));
    const base = snapshot({ destinations: [TOKYO] });
    render(renderInTrip(() => <WeatherCard today="2027-03-19" />, base).element);
    expect(await card()).toHaveTextContent("TokyoThis stay is over.");
  });

  it("warns about typhoons in their season", async () => {
    show("2027-01-05", {}, ["2027-08-20", "2027-08-27"]);
    const region = await card();
    expect(region).toHaveTextContent(
      "Typhoon seasonUsually 1 July to 31 October, most often August and September.",
    );
    expect(await within(region).findByText(/Check storm warnings/)).toBeVisible();
    expect(region).toHaveTextContent("Typhoon season: Japan Meteorological Agency");
  });

  it("gives each place its own dates, opened one at a time", async () => {
    show("2027-01-05", {
      destinations: [TOKYO, HANOI],
      days: [
        day("d1", 0, { date: "2027-03-12" }),
        day("d2", 1, { date: "2027-03-16", destinationId: "dest-2" }),
      ],
    });
    const region = await card();
    const tokyo = within(region).getByRole("button", { name: /Tokyo/ });
    expect(tokyo).toHaveTextContent("Tokyo12 – 15 Mar");
    expect(tokyo).toHaveAttribute("aria-expanded", "true");
    const closed = within(region).getByRole("button", { name: /Hanoi/ });
    expect(closed).toHaveAttribute("aria-expanded", "false");
    expect(closed).toHaveTextContent("Dry season");
    fireEvent.click(closed);
    expect(await within(region).findByText(/Dry season/, { selector: "p" })).toBeVisible();
  });

  it("adds the packing advice to the person's own list, once", async () => {
    const { actions } = show("2026-12-25", {
      checklist: [
        {
          id: "c1",
          version: 1,
          deleted: false,
          updatedAt: 0,
          updatedBy: null,
          label: "warm coat, sweater and scarf",
          done: false,
          ownerUserId: null,
          category: null,
          position: 0,
        } as never,
      ],
    });
    const region = await card();
    fireEvent.click(await within(region).findByRole("button", { name: "Add to my checklist" }));
    expect(actions.addChecklistItem).toHaveBeenCalledTimes(1);
    expect(actions.addChecklistItem).toHaveBeenCalledWith("Small umbrella", {
      personal: true,
      category: "Clothing",
    });
  });

  it("points to the shared checklist when that's where the things are", async () => {
    const shared = ["Warm coat, sweater and scarf", "Small umbrella"].map(
      (label) => ({ id: label, label, ownerUserId: null, done: false }) as never,
    );
    show("2027-01-05", { checklist: shared });
    const region = await card();
    const link = await within(region).findByRole("link", { name: "Open it" });
    expect(link.closest("p")).toHaveTextContent("On the trip's shared checklist.");
    expect(link).toHaveAttribute("href", "/trips/trip-1/checklist");
  });

  it("moves on to the checklist link once everything is added", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-10T03:00:00Z") });
    const base = snapshot({ destinations: [TOKYO] });
    /** A trip that takes the additions in, as the real one does. */
    function Live() {
      const outer = useTrip();
      const [checklist, setChecklist] = useState(outer.trip.checklist);
      const addChecklistItem: typeof outer.actions.addChecklistItem = (label) => {
        setChecklist((was) => [
          ...was,
          { id: label, label, ownerUserId: "me", done: false } as never,
        ]);
        return crypto.randomUUID();
      };
      return (
        <TripProvider
          value={{
            ...outer,
            trip: { ...outer.trip, checklist },
            actions: { ...outer.actions, addChecklistItem },
          }}
        >
          <WeatherCard today="2027-01-10" />
        </TripProvider>
      );
    }
    render(
      renderInTrip(() => <Live />, {
        ...base,
        trip: { ...base.trip!, startDate: "2027-03-12", endDate: "2027-03-19" },
      }).element,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Add to my checklist" }));
    expect(await screen.findByRole("link", { name: "Open it" })).toHaveFocus();
  });

  it("says once what to know about a rainy season, for a stay in part of it", async () => {
    const salalah = { ...TOKYO, countryCode: "OM", city: "Salalah", lat: 17.02, lng: 54.09 };
    const times = (region: HTMLElement) =>
      region.textContent!.split("It can start weeks late").length - 1;
    // Out of the season as it changes, all of it, and into it.
    for (const [from, to] of [
      ["2027-09-15", "2027-09-27"],
      ["2027-07-20", "2027-10-25"],
      ["2027-06-16", "2027-06-26"],
    ] as const) {
      show("2026-12-25", { destinations: [salalah] }, [from, to]);
      const region = await card();
      expect(region).toHaveTextContent("Khareef (monsoon) for part of your stay");
      expect(times(region)).toBe(1);
      cleanup();
    }
  });

  it("still gives the season offline, and offers to try the forecast again", async () => {
    online = false;
    show("2027-03-10");
    const region = await card();
    expect(region).toHaveTextContent("Changing season: winter to spring");
    const retry = await within(region).findByRole("button", { name: "Try again" });
    online = true;
    fireEvent.click(retry);
    expect(await screen.findByRole("list", { name: /Forecast for Tokyo/ })).toBeInTheDocument();
  });

  it("says when the averages are only an estimate", async () => {
    const time: string[] = [];
    for (let t = Date.UTC(2016, 0, 1); t < Date.UTC(2026, 0, 1); t += 86_400_000)
      time.push(new Date(t).toISOString().slice(0, 10));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.startsWith("/climate/")) return new Response("", { status: 404 });
        if (!url.includes("archive-api")) return Response.json(forecast("2026-12-25"));
        const fill = (value: number) => time.map(() => value);
        return Response.json({
          daily: {
            time,
            temperature_2m_max: fill(13),
            temperature_2m_min: fill(4),
            precipitation_sum: fill(1),
          },
        });
      }),
    );
    show("2026-12-25");
    const region = await card();
    expect(await within(region).findByText("Estimated averages")).toBeVisible();
    expect(region).not.toHaveTextContent("Official averages");
    expect(region).toHaveTextContent("Averages: estimated from Open-Meteo's 2016-2025 records.");
  });

  it("asks for what it needs, and goes away once the trip is over", async () => {
    show("2027-01-05", {}, [null, null]);
    expect(await screen.findByRole("link", { name: "Add your trip dates" })).toBeVisible();
    cleanup();
    show("2027-01-05", { destinations: [destination("dest-1", "JP", null)] });
    expect(await card()).toHaveTextContent("Weather needs a city. Add one in Japan");
    cleanup();
    // Someone who can only view the trip can't do either.
    show("2027-01-05", { canEdit: false }, [null, null]);
    expect(await card()).toHaveTextContent("show here once the trip has dates");
    expect(screen.queryByRole("link", { name: /trip dates/ })).toBeNull();
    cleanup();
    show("2027-01-05", { canEdit: false, destinations: [destination("dest-1", "JP", null)] });
    expect(await card()).toHaveTextContent("Its weather shows here once the trip names a city.");
    cleanup();
    show("2027-03-19");
    expect(await card()).toBeInTheDocument();
    cleanup();
    show("2027-03-20");
    expect(await screen.findByText("Rest of the page")).toBeVisible();
    expect(screen.queryByRole("region", { name: "Weather and season" })).toBeNull();
  });
});

describe("DayWeather", () => {
  const showDay = (date: string) => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-10T03:00:00Z") });
    render(
      <main>
        <DayWeather date={date} destination={TOKYO} />
      </main>,
    );
  };
  it("shows a plan day's forecast", async () => {
    showDay("2027-03-10");
    expect(await screen.findByText(/Rain, 5° to 15°C, 90% rain/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Weather data by Open-Meteo.com/ })).toHaveAttribute(
      "href",
      "https://open-meteo.com/",
    );
    cleanup();
    showDay("2027-03-20");
    expect(await screen.findByText(/Sunny, 5° to 15°C, 5% rain/)).toHaveTextContent("rough guide");
  });
  it("gives the age of a copy from yesterday", async () => {
    showDay("2027-03-12");
    expect(await screen.findByText(/Sunny, 5° to 15°C/)).not.toHaveTextContent("saved");
    cleanup();
    online = false;
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-12T02:00:00Z") });
    render(<DayWeather date="2027-03-12" destination={TOKYO} />);
    expect(await screen.findByText(/Sunny, 5° to 15°C/)).toHaveTextContent(/saved 47 hours ago/);
  });
  it("shows nothing for a day the forecast doesn't reach", async () => {
    showDay("2027-04-20");
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByRole("main")).toBeEmptyDOMElement();
  });
});
