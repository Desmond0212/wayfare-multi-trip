// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetGeoForTests,
  guessCategory,
  isGoogleMapsUrl,
  parseGoogleMapsUrl,
  resolveInput,
  toCandidate,
  wikidataImage,
} from "@/server/geo";

beforeEach(() => __resetGeoForTests());

const ICHIRAN = {
  osm_type: "node",
  osm_id: 123,
  lat: "35.6905",
  lon: "139.7036",
  category: "amenity",
  type: "restaurant",
  name: "一蘭",
  display_name: "一蘭, Shinjuku, Tokyo, Japan",
  namedetails: { name: "一蘭", "name:en": "Ichiran" },
  extratags: {
    opening_hours: "24/7",
    website: "ichiran.com",
    wikidata: "Q11581946",
    cuisine: "ramen",
  },
  address: {
    road: "Shinjuku-dori",
    house_number: "3-34-11",
    suburb: "Shinjuku",
    city: "Tokyo",
    country_code: "jp",
  },
};

describe("reading Google Maps links", () => {
  it("prefers the exact pin over the map centre", () => {
    const url =
      "https://www.google.com/maps/place/Ichiran+Shinjuku/@35.6900,139.7000,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d35.6905!4d139.7036";
    expect(parseGoogleMapsUrl(url)).toEqual({
      name: "Ichiran Shinjuku",
      lat: 35.6905,
      lng: 139.7036,
    });
  });

  it("reads search links and coordinate-only links", () => {
    expect(
      parseGoogleMapsUrl("https://www.google.com/maps/search/?api=1&query=Senso-ji"),
    ).toMatchObject({
      name: "Senso-ji",
    });
    expect(parseGoogleMapsUrl("https://maps.google.com/?q=35.71,139.79")).toEqual({
      name: null,
      lat: 35.71,
      lng: 139.79,
    });
  });

  it("knows which links are Google Maps", () => {
    expect(isGoogleMapsUrl(new URL("https://maps.app.goo.gl/abc"))).toBe(true);
    expect(isGoogleMapsUrl(new URL("https://goo.gl/maps/abc"))).toBe(true);
    expect(isGoogleMapsUrl(new URL("https://www.google.co.jp/maps/place/X"))).toBe(true);
    expect(isGoogleMapsUrl(new URL("https://www.google.com/search?q=x"))).toBe(false);
    expect(isGoogleMapsUrl(new URL("https://evil.example/maps/place/x"))).toBe(false);
  });
});

describe("OpenStreetMap results", () => {
  it("maps a result with English name, address, hours and category", () => {
    expect(toCandidate(ICHIRAN)).toMatchObject({
      ref: "N123",
      name: "Ichiran",
      category: "food",
      address: "3-34-11 Shinjuku-dori, Shinjuku, Tokyo",
      city: "Tokyo",
      countryCode: "JP",
      openingHours: "24/7",
      website: "https://ichiran.com/",
      wikidata: "Q11581946",
    });
  });

  it("guesses categories", () => {
    expect(guessCategory("amenity", "cafe")).toBe("cafe");
    expect(guessCategory("tourism", "hotel")).toBe("stay");
    expect(guessCategory("tourism", "museum")).toBe("attraction");
    expect(guessCategory("historic", "castle")).toBe("attraction");
    expect(guessCategory("shop", "clothes")).toBe("shopping");
    expect(guessCategory("leisure", "park")).toBe("nature");
    expect(guessCategory("aeroway", "aerodrome")).toBe("transport");
    expect(guessCategory("amenity", "bar")).toBe("nightlife");
  });
});

describe("resolving pasted input", () => {
  it("follows a short link and keeps results near its pin, closest first", async () => {
    const full =
      "https://www.google.com/maps/place/Ichiran+Shinjuku/@35.69,139.70,17z/data=!3d35.6905!4d139.7036";
    const far = { ...ICHIRAN, osm_id: 999, lat: "34.69", lon: "135.50" };
    const near = { ...ICHIRAN, osm_id: 124, lat: "35.6910", lon: "139.7040" };
    const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith("https://maps.app.goo.gl/")) {
        expect(init?.redirect).toBe("manual");
        return new Response(null, { status: 302, headers: { location: full } });
      }
      if (url.startsWith("https://www.google.com/maps/place/")) return new Response("ok");
      if (url.startsWith("https://nominatim.openstreetmap.org/search")) {
        const params = new URL(url).searchParams;
        expect(params.get("q")).toBe("Ichiran Shinjuku");
        expect(params.get("viewbox")).toBeTruthy();
        expect(new Headers(init?.headers).get("user-agent")).toMatch(/^Wayfare\//);
        return Response.json([near, far, ICHIRAN]);
      }
      return new Response("unexpected", { status: 500 });
    }) as unknown as typeof fetch;

    const result = await resolveInput(
      { input: "https://maps.app.goo.gl/x7Kp2" },
      "https://wayfare.test",
      fetchImpl,
    );
    expect(result.understood).toEqual({
      from: "google-link",
      name: "Ichiran Shinjuku",
      lat: 35.6905,
      lng: 139.7036,
    });
    expect(result.candidates.map((c) => c.ref)).toEqual(["N123", "N124"]);
    expect(result.candidates[0]!.distanceFromLinkM).toBe(0);
  });

  it("reads the title of other pages and searches for it", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.startsWith("https://www.tiktok.com/")) {
        return new Response(
          '<html><head><meta property="og:title" content="Glitch Coffee | TikTok"></head></html>',
          { headers: { "content-type": "text/html" } },
        );
      }
      if (url.startsWith("https://nominatim.openstreetmap.org/search")) {
        expect(new URL(url).searchParams.get("q")).toBe("Glitch Coffee");
        expect(new URL(url).searchParams.get("countrycodes")).toBe("jp");
        return Response.json([]);
      }
      return new Response("unexpected", { status: 500 });
    }) as unknown as typeof fetch;
    const result = await resolveInput(
      { input: "https://www.tiktok.com/@someone/video/1", countryCodes: ["JP"] },
      "https://wayfare.test",
      fetchImpl,
    );
    expect(result.understood).toMatchObject({ from: "link-title", name: "Glitch Coffee" });
  });

  it("refuses links to private addresses", async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    await expect(
      resolveInput({ input: "http://127.0.0.1/admin" }, "https://wayfare.test", fetchImpl),
    ).rejects.toThrow("bad-link");
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("Wikimedia photo", () => {
  it("returns the image with author and licence", async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("wikidata.org")) {
        return Response.json({
          entities: {
            Q1: { claims: { P18: [{ mainsnak: { datavalue: { value: "Senso-ji.jpg" } } }] } },
          },
        });
      }
      return Response.json({
        query: {
          pages: {
            "1": {
              imageinfo: [
                {
                  thumburl: "https://upload.wikimedia.org/thumb/Senso-ji.jpg",
                  descriptionurl: "https://commons.wikimedia.org/wiki/File:Senso-ji.jpg",
                  extmetadata: {
                    Artist: { value: '<a href="x">Jane Photographer</a>' },
                    LicenseShortName: { value: "CC BY-SA 4.0" },
                  },
                },
              ],
            },
          },
        },
      });
    }) as unknown as typeof fetch;
    expect(await wikidataImage("Q1", fetchImpl)).toEqual({
      url: "https://upload.wikimedia.org/thumb/Senso-ji.jpg",
      credit: "Jane Photographer",
      licence: "CC BY-SA 4.0",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Senso-ji.jpg",
    });
  });
});
