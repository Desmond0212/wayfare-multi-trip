// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  __resetGeoForTests,
  geoapifyCandidate,
  guessCategory,
  lookupPlace,
  resolveInput,
  searchPlaces,
  shorterName,
  toCandidate,
  wikidataImage,
  type GeoContext,
} from "@/server/geo";

beforeEach(() => __resetGeoForTests());

function ctx(fetchImpl: typeof fetch, extra: Partial<GeoContext> = {}): GeoContext {
  return { origin: "https://wayfare.test", fetchImpl, ...extra };
}

/** Answers by URL prefix; records every URL asked for. */
function route(map: Record<string, () => Response>) {
  const calls: string[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    const hit = Object.keys(map).find((prefix) => url.startsWith(prefix));
    return hit ? map[hit]!() : new Response("unexpected", { status: 500 });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const NOMINATIM_SEARCH = "https://nominatim.openstreetmap.org/search";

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
      if (url.startsWith("https://nominatim.openstreetmap.org/search")) {
        const params = new URL(url).searchParams;
        expect(params.get("q")).toBe("Ichiran Shinjuku");
        expect(params.get("viewbox")).toBeTruthy();
        expect(new Headers(init?.headers).get("user-agent")).toMatch(/^Wayfare\//);
        return Response.json([near, far, ICHIRAN]);
      }
      return new Response("unexpected", { status: 500 });
    }) as unknown as typeof fetch;

    const result = await resolveInput({ input: "https://maps.app.goo.gl/x7Kp2" }, ctx(fetchImpl));
    expect(result.understood).toEqual({
      from: "google-link",
      name: "Ichiran Shinjuku",
      lat: 35.6905,
      lng: 139.7036,
      exact: true,
    });
    expect(result.source).toBe("openstreetmap");
    expect(result.candidates.map((c) => c.ref)).toEqual(["N123", "N124"]);
    // The full Maps URL already names the place: Google's page is never loaded.
    expect(fetchImpl).toHaveBeenCalledTimes(2);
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
        // Places outside the trip's countries are ranked lower, never hidden.
        expect(new URL(url).searchParams.get("countrycodes")).toBeNull();
        return Response.json([]);
      }
      return new Response("unexpected", { status: 500 });
    }) as unknown as typeof fetch;
    const result = await resolveInput(
      { input: "https://www.tiktok.com/@someone/video/1", countryCodes: ["JP"] },
      ctx(fetchImpl),
    );
    expect(result.understood).toMatchObject({ from: "link-title", name: "Glitch Coffee" });
  });

  it("refuses links to private addresses", async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    await expect(resolveInput({ input: "http://127.0.0.1/admin" }, ctx(fetchImpl))).rejects.toThrow(
      "bad-link",
    );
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

describe("when OpenStreetMap won't answer", () => {
  it("says busy on a CDN throttle (629), then stops asking for a while", async () => {
    const { fetchImpl, calls } = route({
      // Node can't build a 629 Response; Workers pass one through as ok: false.
      [NOMINATIM_SEARCH]: () =>
        ({
          status: 629,
          ok: false,
          headers: new Headers({ "retry-after": "0", "x-cache": "MISS" }),
          text: async () => "Error 629 Unknown Error",
        }) as unknown as Response,
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await expect(searchPlaces({ q: "Ben Thanh Market" }, ctx(fetchImpl))).rejects.toMatchObject({
      status: 503,
      code: "lookup-busy",
    });
    await expect(searchPlaces({ q: "Okkio" }, ctx(fetchImpl))).rejects.toMatchObject({
      code: "lookup-busy",
    });
    expect(calls).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith("nominatim: refused", "/search", 629, expect.anything());
    warn.mockRestore();
  });

  it("says blocked on 403, and failed on a page that isn't JSON", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const blocked = route({
      [NOMINATIM_SEARCH]: () => new Response("Access denied", { status: 403 }),
    });
    await expect(searchPlaces({ q: "Okkio" }, ctx(blocked.fetchImpl))).rejects.toMatchObject({
      code: "lookup-blocked",
    });
    __resetGeoForTests();
    const html = route({ [NOMINATIM_SEARCH]: () => new Response("<html>hi</html>") });
    await expect(searchPlaces({ q: "Okkio" }, ctx(html.fetchImpl))).rejects.toMatchObject({
      code: "lookup-failed",
    });
    warn.mockRestore();
  });

  it("asks Geoapify instead when its key is set, keeping only OpenStreetMap results", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { fetchImpl, calls } = route({
      [NOMINATIM_SEARCH]: () => new Response("busy", { status: 429 }),
      "https://api.geoapify.com/v1/geocode/search": () =>
        Response.json({
          results: [
            {
              name: "Bến Thành Market",
              lat: 10.77253,
              lon: 106.69804,
              country_code: "vn",
              city: "Ho Chi Minh City",
              address_line2: "Lê Lợi, Bến Thành, Ho Chi Minh City",
              formatted: "Bến Thành Market, Lê Lợi, Ho Chi Minh City, Vietnam",
              category: "commercial.marketplace",
              place_id: "51abc",
              datasource: {
                sourcename: "openstreetmap",
                raw: {
                  osm_type: "w",
                  osm_id: 39514795,
                  "name:en": "Ben Thanh Market",
                  website: "benthanh.vn",
                },
              },
            },
            {
              name: "Ben Thanh (whosonfirst)",
              lat: 10.77,
              lon: 106.69,
              place_id: "51def",
              datasource: { sourcename: "whosonfirst" },
            },
          ],
        }),
    });
    const found = await searchPlaces(
      { q: "Ben Thanh Market", near: { lat: 10.77, lng: 106.7 } },
      ctx(fetchImpl, { geoapifyKey: "test-key" }),
    );
    expect(found.source).toBe("geoapify");
    expect(found.results).toHaveLength(1);
    expect(found.results[0]).toMatchObject({
      ref: "W39514795",
      name: "Ben Thanh Market",
      category: "shopping",
      countryCode: "VN",
      website: "https://benthanh.vn/",
      openingHours: null,
    });
    const asked = new URL(calls[1]!);
    expect(asked.searchParams.get("text")).toBe("Ben Thanh Market");
    expect(asked.searchParams.get("bias")).toBe("proximity:106.7,10.77");
    expect(asked.searchParams.get("format")).toBe("json");
    // The key is never logged.
    expect(JSON.stringify(warn.mock.calls)).not.toContain("test-key");
    warn.mockRestore();
  });

  it("keeps a Geoapify result without an OpenStreetMap id under a G: ref", () => {
    expect(
      geoapifyCandidate({
        name: "Whose Studio",
        lat: 10.78,
        lon: 106.7,
        place_id: "51f0aa",
        datasource: { sourcename: "openstreetmap" },
      }),
    ).toMatchObject({ ref: "G:51f0aa", name: "Whose Studio", wikidata: null });
  });

  it("still finds the photo from the search's Wikidata id", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { fetchImpl } = route({
      "https://nominatim.openstreetmap.org/lookup": () => new Response("x", { status: 509 }),
      "https://www.wikidata.org/": () => Response.json({ entities: { Q42: { claims: {} } } }),
    });
    const looked = await lookupPlace("W1", ctx(fetchImpl), "Q42");
    expect(looked).toEqual({ candidate: null, image: null });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://www.wikidata.org/wiki/Special:EntityData/Q42.json",
      expect.anything(),
    );
    await expect(lookupPlace("javascript:1", ctx(fetchImpl))).rejects.toMatchObject({
      code: "bad-ref",
    });
    warn.mockRestore();
  });
});

describe("pasted input", () => {
  it("searches an app link's name alone, then its full text when that finds nothing", async () => {
    const { fetchImpl, calls } = route({
      "https://maps.app.goo.gl/": () =>
        new Response(null, {
          status: 302,
          headers: {
            location: "https://maps.google.com/?q=40+Foundry+St,+Wakefield,+MA+01880&ftid=0x1:0x2",
          },
        }),
      [NOMINATIM_SEARCH]: () => Response.json([]),
    });
    const result = await resolveInput(
      { input: "https://maps.app.goo.gl/abc?g_st=ic" },
      ctx(fetchImpl),
    );
    expect(result.understood.name).toBe("40 Foundry St");
    const asked = calls
      .filter((url) => url.startsWith(NOMINATIM_SEARCH))
      .map((url) => new URL(url).searchParams.get("q"));
    expect(asked).toEqual(["40 Foundry St", "40 Foundry St, Wakefield, MA 01880"]);
  });

  it("looks up the place at typed coordinates", async () => {
    const { fetchImpl, calls } = route({
      "https://nominatim.openstreetmap.org/reverse": () => Response.json(ICHIRAN),
    });
    const result = await resolveInput({ input: "35.6905, 139.7036" }, ctx(fetchImpl));
    expect(new URL(calls[0]!).searchParams.get("lat")).toBe("35.6905");
    expect(result.candidates.map((c) => c.ref)).toEqual(["N123"]);
    expect(result.understood).toMatchObject({ name: null, lat: 35.6905 });
  });

  it("ignores page titles like 'Google Search'", async () => {
    const { fetchImpl, calls } = route({
      "https://blog.example/": () =>
        new Response("<html><head><title>Google Search</title></head></html>", {
          headers: { "content-type": "text/html" },
        }),
    });
    const result = await resolveInput({ input: "https://blog.example/post" }, ctx(fetchImpl));
    expect(result.understood.name).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it("ranks places in the trip's countries first without hiding the rest", async () => {
    const tokyo = ICHIRAN;
    const saigon = { ...ICHIRAN, osm_id: 5, address: { ...ICHIRAN.address, country_code: "vn" } };
    const { fetchImpl } = route({ [NOMINATIM_SEARCH]: () => Response.json([tokyo, saigon]) });
    const found = await searchPlaces({ q: "Ichiran", countryCodes: ["vn"] }, ctx(fetchImpl));
    expect(found.results.map((c) => c.ref)).toEqual(["N5", "N123"]);
  });
});

describe("shorter names", () => {
  it("drops descriptions OpenStreetMap leaves out", () => {
    expect(shorterName("Soha plant-based Tea & Coffee")).toBe("Soha plant-based");
    expect(shorterName("Okkio Caffe - Nguyen Hue")).toBe("Okkio Caffe");
    expect(shorterName("The Workshop Coffee (District 1)")).toBe("The Workshop");
    expect(shorterName("Whose Studio")).toBe("Whose");
    expect(shorterName("Ben Thanh Market")).toBeNull();
    expect(shorterName("Bar")).toBeNull();
  });

  it("tries the short form only when the full name finds nothing", async () => {
    const { fetchImpl, calls } = route({
      [NOMINATIM_SEARCH]: () => Response.json([]),
    });
    await resolveInput(
      { input: "Soha plant-based Tea & Coffee", near: { lat: 10.776, lng: 106.7 } },
      ctx(fetchImpl),
    );
    expect(calls.map((url) => new URL(url).searchParams.get("q"))).toEqual([
      "Soha plant-based Tea & Coffee",
      "Soha plant-based",
    ]);
  });

  it("keeps a short form's results only near where the traveller is looking", async () => {
    const pond = { ...ICHIRAN, osm_id: 77, name: "Whose Pond", lat: "41.37", lon: "-73.41" };
    const shop = { ...ICHIRAN, osm_id: 78, name: "Whose", lat: "10.78", lon: "106.70" };
    const { fetchImpl } = route({
      [NOMINATIM_SEARCH]: () => Response.json([]),
    });
    let call = 0;
    const answers = [[], [pond, shop]];
    const fetchTwice = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).startsWith(NOMINATIM_SEARCH)
        ? Response.json(answers[call++] ?? [])
        : fetchImpl(input, init),
    ) as unknown as typeof fetch;
    const result = await resolveInput(
      { input: "Whose Studio", near: { lat: 10.776, lng: 106.7 } },
      ctx(fetchTwice),
    );
    expect(result.candidates.map((c) => c.ref)).toEqual(["N78"]);

    __resetGeoForTests();
    const nowhere = route({ [NOMINATIM_SEARCH]: () => Response.json([]) });
    await resolveInput({ input: "Whose Studio" }, ctx(nowhere.fetchImpl));
    expect(nowhere.calls).toHaveLength(1);
  });
});

describe("review fixes", () => {
  it("doesn't let queued searches reach OpenStreetMap after it refuses", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { fetchImpl, calls } = route({
      [NOMINATIM_SEARCH]: () => new Response("Access denied", { status: 403 }),
    });
    const results = await Promise.allSettled(
      ["aaa", "bbb", "ccc"].map((q) => searchPlaces({ q }, ctx(fetchImpl))),
    );
    expect(calls).toHaveLength(1);
    expect(results.map((r) => (r.status === "rejected" ? r.reason.code : "ok"))).toEqual([
      "lookup-blocked",
      "lookup-blocked",
      "lookup-blocked",
    ]);
    warn.mockRestore();
  });

  it("looks at the pin when the link's name matches only far away", async () => {
    const hanoi = { ...ICHIRAN, osm_id: 1, name: "Okkio", lat: "21.03", lon: "105.85" };
    const atPin = { ...ICHIRAN, osm_id: 2, name: "Okkio Caffe", lat: "10.7758", lon: "106.7032" };
    const { fetchImpl, calls } = route({
      [NOMINATIM_SEARCH]: () => Response.json([hanoi]),
      "https://nominatim.openstreetmap.org/reverse": () => Response.json(atPin),
    });
    const result = await resolveInput(
      {
        input:
          "https://www.google.com/maps/place/Okkio+Caffe/@10.77,106.70,17z/data=!3d10.7758!4d106.7032",
      },
      ctx(fetchImpl),
    );
    expect(result.candidates.map((c) => c.ref)).toEqual(["N2"]);
    expect(calls.some((url) => url.includes("/reverse"))).toBe(true);
  });

  it("reads a link pasted with words around it", async () => {
    const { fetchImpl, calls } = route({
      "https://maps.app.goo.gl/": () => new Response("page", { status: 200 }),
      [NOMINATIM_SEARCH]: () => Response.json([]),
    });
    const result = await resolveInput(
      { input: "Win Villa Coffee https://maps.app.goo.gl/abc" },
      ctx(fetchImpl),
    );
    expect(result.understood).toMatchObject({ from: "google-link", name: "Win Villa Coffee" });
    expect(new URL(calls.at(-1)!).searchParams.get("q")).toBe("Win Villa Coffee");
  });

  it("hands a link that redirects into Google over to the Google reader", async () => {
    const { fetchImpl, calls } = route({
      "https://bit.ly/": () =>
        new Response(null, {
          status: 301,
          headers: { location: "https://www.google.com/maps/place/Okkio/@10.77,106.70,17z" },
        }),
      [NOMINATIM_SEARCH]: () => Response.json([]),
    });
    const result = await resolveInput({ input: "https://bit.ly/x" }, ctx(fetchImpl));
    expect(result.understood).toMatchObject({ from: "google-link", name: "Okkio" });
    expect(calls.filter((url) => url.includes("google.com"))).toEqual([]);
  });

  it("refuses IP addresses and local names in pasted links", async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    for (const input of [
      "http://[::ffff:127.0.0.1]:8080/",
      "http://100.64.0.1/",
      "http://2130706433/",
      "http://router/",
      "http://printer.lan/",
    ]) {
      await expect(resolveInput({ input }, ctx(fetchImpl)), input).rejects.toThrow("bad-link");
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
