import { describe, expect, it } from "vitest";
import { stayWeather } from "@/lib/stay-weather";
import type { Forecast, PlaceStay } from "@/lib/weather";
import { TOKYO } from "@/test/weather-fixtures";

const stay: PlaceStay = {
  destination: TOKYO,
  from: "2027-03-12",
  to: "2027-03-19",
  wholeTrip: false,
};
const on = (today: string, forecast: Forecast | null = null) =>
  stayWeather(stay, { countryCode: "JP", lat: TOKYO.lat, lng: TOKYO.lng }, today, {
    forecast,
    normals: null,
  });

describe("a stay's weather", () => {
  it("is about the days still to come", () => {
    expect(on("2027-01-05")).toMatchObject({ from: "2027-03-12", to: "2027-03-19", over: false });
    expect(on("2027-03-17")).toMatchObject({ from: "2027-03-17", to: "2027-03-19", over: false });
    expect(on("2027-03-19")).toMatchObject({ from: "2027-03-19", over: false });
    expect(on("2027-03-20").over).toBe(true);
  });

  it("isn't covered while there's no forecast", () => {
    expect(on("2027-03-17")).toMatchObject({ days: [], months: [], covered: false });
  });
});
