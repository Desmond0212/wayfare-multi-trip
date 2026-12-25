import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DayWeather } from "@/components/weather/DayWeather";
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
  const { element, value } = renderInTrip(() => <WeatherCard today={today} />, trip);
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

  it("warns about typhoons in their season", async () => {
    show("2027-01-05", {}, ["2027-08-20", "2027-08-27"]);
    const region = await card();
    expect(region).toHaveTextContent(
      "Typhoon seasonUsually 1 July to 31 October, most often August and September.",
    );
    expect(await within(region).findByText(/Check storm warnings/)).toBeVisible();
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
    expect(tokyo).toHaveTextContent("Tokyo12 Mar");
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

  it("asks for what it needs, and goes away once the trip is over", async () => {
    show("2027-01-05", {}, [null, null]);
    expect(await screen.findByRole("link", { name: "Add your trip dates" })).toBeVisible();
    cleanup();
    show("2027-01-05", { destinations: [destination("dest-1", "JP", null)] });
    expect(await card()).toHaveTextContent("Weather needs a city. Add one in Japan");
    cleanup();
    show("2027-03-19");
    expect(await card()).toBeInTheDocument();
    cleanup();
    show("2027-03-20");
    await vi.waitFor(() => expect(document.body.textContent).toBe(""));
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
    cleanup();
    showDay("2027-03-20");
    expect(await screen.findByText(/Sunny, 5° to 15°C, 5% rain/)).toHaveTextContent("rough guide");
  });
  it("shows nothing for a day the forecast doesn't reach", async () => {
    showDay("2027-04-20");
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByRole("main")).toBeEmptyDOMElement();
  });
});
