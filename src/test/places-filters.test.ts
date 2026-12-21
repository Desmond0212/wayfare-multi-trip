import { describe, expect, it } from "vitest";
import { mapPoints } from "@/components/map/map-points";
import { cleanPin, cleanUrl } from "@/components/places/PlaceForm";
import {
  countryOfPlace,
  filterPlaces,
  hasFilters,
  placeDistanceKm,
  sortPlaces,
  todayIsoDate,
  validatePlaceSearch,
} from "@/lib/place-filters";
import { DESTINATION, makePlace } from "./places-fixtures";

const banhMi = makePlace({
  id: "a",
  name: "Bánh Mì Huỳnh Hoa",
  category: "food",
  lat: 10.771,
  lng: 106.692,
});
const cafe = makePlace({
  id: "b",
  name: "The Workshop",
  category: "cafe",
  lat: 10.774,
  lng: 106.704,
  visited: true,
});
const shop = makePlace({
  id: "c",
  name: "Whose Studio",
  category: "shopping",
  note: "linen shirts",
  branches: [
    { id: "b1", name: "District 1", lat: 10.78, lng: 106.7 },
    { id: "b2", name: "Thảo Điền" },
  ],
});
const noPin = makePlace({ id: "d", name: "Aardvark Bar", category: "nightlife" });
const all = [banhMi, cafe, shop, noPin];

describe("validatePlaceSearch", () => {
  it("keeps known values and drops the rest", () => {
    expect(
      validatePlaceSearch({
        q: "pho",
        cat: "food",
        star: "1",
        visited: "no",
        place: "a",
        city: "dest-1",
      }),
    ).toEqual({ q: "pho", cat: "food", star: true, visited: "no", place: "a", city: "dest-1" });
    expect(validatePlaceSearch({ cat: "spaceport", visited: "maybe", star: "0", q: "  " })).toEqual(
      {},
    );
  });

  it("knows when filters are on", () => {
    expect(hasFilters({ place: "a" })).toBe(false);
    expect(hasFilters({ cat: "food" })).toBe(true);
  });
});

describe("filterPlaces", () => {
  it("matches text without accents, across notes and branch names", () => {
    expect(filterPlaces(all, { q: "banh mi" }, { starred: [] }).map((p) => p.id)).toEqual(["a"]);
    expect(filterPlaces(all, { q: "LINEN" }, { starred: [] }).map((p) => p.id)).toEqual(["c"]);
    expect(filterPlaces(all, { q: "thao dien" }, { starred: [] }).map((p) => p.id)).toEqual(["c"]);
  });

  it("filters by category, star and visited", () => {
    expect(filterPlaces(all, { cat: "cafe" }, { starred: [] }).map((p) => p.id)).toEqual(["b"]);
    expect(filterPlaces(all, { star: true }, { starred: ["d"] }).map((p) => p.id)).toEqual(["d"]);
    expect(filterPlaces(all, { visited: "yes" }, { starred: [] }).map((p) => p.id)).toEqual(["b"]);
    expect(filterPlaces(all, { visited: "no" }, { starred: [] })).toHaveLength(3);
    expect(filterPlaces(all, { city: "elsewhere" }, { starred: [] })).toHaveLength(0);
  });
});

describe("distances and sorting", () => {
  const here = { lat: 10.7745, lng: 106.704 };

  it("uses the nearest branch and gives null without a pin", () => {
    expect(placeDistanceKm(cafe, here)).toBeLessThan(0.1);
    expect(placeDistanceKm(shop, here)).toBeGreaterThan(0.5);
    expect(placeDistanceKm(noPin, here)).toBeNull();
    expect(placeDistanceKm(cafe, null)).toBeNull();
  });

  it("sorts nearest first with unpinned places last", () => {
    expect(sortPlaces(all, here).map((p) => p.id)).toEqual(["b", "c", "a", "d"]);
    expect(sortPlaces(all, null)).toBe(all);
  });
});

describe("helpers", () => {
  it("finds a place's country", () => {
    expect(countryOfPlace(banhMi, [DESTINATION])).toBe("VN");
    expect(countryOfPlace(banhMi, [])).toBeNull();
  });

  it("formats today as a local ISO date", () => {
    expect(todayIsoDate(new Date(2027, 2, 5))).toBe("2027-03-05");
  });

  it("makes one map pin per located place or branch", () => {
    const points = mapPoints(all);
    expect(points.map((p) => p.id)).toEqual(["a:a", "b:b", "c:b1"]);
    expect(points[2]!.name).toBe("Whose Studio · District 1");
  });

  it("cleans links and pins typed into the form", () => {
    expect(cleanUrl("example.com/menu")).toBe("https://example.com/menu");
    expect(cleanUrl("javascript:alert(1)")).toBeNull();
    expect(cleanPin("", "")).toEqual({ lat: null, lng: null });
    expect(cleanPin("10.77", "106.7")).toEqual({ lat: 10.77, lng: 106.7 });
    expect(cleanPin("10.77", "")).toBe("invalid");
    expect(cleanPin("91", "0")).toBe("invalid");
  });
});
