// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
  isGoogleLink,
  nameFromLabel,
  parseDegrees,
  readGoogleLink,
  readGoogleUrl,
  splitLink,
} from "@/server/google-links";

/** A fake fetch that answers each URL prefix with a redirect (or a status) and records calls. */
function redirects(map: Record<string, string | number>) {
  const calls: string[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    expect(init?.redirect).toBe("manual");
    const hit = Object.keys(map).find((prefix) => url.startsWith(prefix));
    if (!hit) return new Response("unexpected", { status: 500 });
    const to = map[hit]!;
    if (typeof to === "number") return new Response("page", { status: to });
    return new Response(null, { status: 302, headers: { location: to } });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

describe("reading one Google URL", () => {
  it("takes the exact pin over the map centre", () => {
    const url =
      "https://www.google.com/maps/place/Ichiran+Shinjuku/@35.6900,139.7000,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d35.6905!4d139.7036";
    expect(readGoogleUrl(url)).toEqual({
      name: "Ichiran Shinjuku",
      label: "Ichiran Shinjuku",
      lat: 35.6905,
      lng: 139.7036,
      exact: true,
    });
  });

  it("keeps a map centre as a centre, not a pin", () => {
    expect(
      readGoogleUrl("https://www.google.com/maps/search/Ben+Thanh+Market/@10.80,106.70,14z"),
    ).toEqual({
      name: "Ben Thanh Market",
      label: "Ben Thanh Market",
      lat: 10.8,
      lng: 106.7,
      exact: false,
    });
  });

  it("reads the name from app links that add the address", () => {
    const ios =
      "https://maps.google.com/?q=Win+Villa+Coffee,+5+Khe+Sanh,+Xu%C3%A2n+H%C6%B0%C6%A1ng+-+%C4%90%C3%A0+L%E1%BA%A1t&ftid=0x1:0x2";
    expect(readGoogleUrl(ios)).toMatchObject({
      name: "Win Villa Coffee",
      label: "Win Villa Coffee, 5 Khe Sanh, Xuân Hương - Đà Lạt",
      lat: null,
    });
    const android =
      "https://www.google.com/maps/place/RINZ+LAUNDRY,+Jl.+Sepinggan+Baru,+Balikpapan/data=!4m2!3m1!1s0x2df1:0x7a31";
    expect(readGoogleUrl(android)).toMatchObject({ name: "RINZ LAUNDRY", lat: null });
  });

  it("reads points: coordinates in q, and a dropped pin's degrees", () => {
    expect(readGoogleUrl("https://maps.google.com/?q=35.71,139.79")).toEqual({
      name: null,
      label: null,
      lat: 35.71,
      lng: 139.79,
      exact: true,
    });
    const dropped = readGoogleUrl(
      "https://www.google.com/maps/place/47%C2%B044'43.3%22N+122%C2%B018'28.6%22W/@47.7453489,-122.3085993,266m",
    );
    expect(dropped.name).toBeNull();
    expect(dropped.exact).toBe(true);
    expect(dropped.lat).toBeCloseTo(47.74536, 4);
    expect(dropped.lng).toBeCloseTo(-122.30794, 4);
  });

  it("reads Google search links by their q, but never a share token or an anti-bot token", () => {
    expect(readGoogleUrl("https://www.google.com/search?q=11+Garmentory&kgmid=/g/11x").name).toBe(
      "11 Garmentory",
    );
    expect(
      readGoogleUrl("https://www.google.com/share.google?q=pjv7BJoghZhjNhHfG").name,
    ).toBeNull();
    expect(
      readGoogleUrl(
        "https://www.google.com/sorry/index?continue=https://www.google.com/maps/place/Okkio/@10.77,106.70,17z&q=EgQgAQIDGNy",
      ).name,
    ).toBe("Okkio");
    expect(
      readGoogleUrl(
        "https://consent.google.com/m?continue=https://www.google.com/maps/place/Okkio+Caffe/data%3D!3d10.7758!4d106.7032&gl=DE",
      ),
    ).toMatchObject({ name: "Okkio Caffe", lat: 10.7758, exact: true });
  });

  it("splits a label at its first comma", () => {
    expect(nameFromLabel("Pizza 4P's Ben Thanh, 8 Thu Khoa Huan")).toBe("Pizza 4P's Ben Thanh");
    expect(parseDegrees("10°46'21.1\"N 106°41'52.9\"E")).toMatchObject({
      lat: expect.closeTo(10.7725, 3),
    });
  });
});

describe("which links are Google's", () => {
  it("knows short, share, Maps and Search links", () => {
    for (const link of [
      "https://maps.app.goo.gl/abc",
      "https://goo.gl/maps/abc",
      "https://share.google/abc",
      "https://g.co/kgs/abc",
      "https://www.google.co.jp/maps/place/X",
      "https://maps.google.com/?q=X",
      "https://www.google.com/search?q=x",
    ]) {
      expect(isGoogleLink(new URL(link)), link).toBe(true);
    }
    for (const link of [
      "https://evil.example/maps/place/x",
      "https://google.evil.com/maps/place/x",
      "https://notgoogle.com/maps/place/x",
      "https://www.google.com/about",
    ]) {
      expect(isGoogleLink(new URL(link)), link).toBe(false);
    }
  });
});

describe("following a link", () => {
  it("doesn't fetch a full Maps link that already names the place", async () => {
    const { fetchImpl, calls } = redirects({});
    const reading = await readGoogleLink(
      new URL(
        "https://www.google.com/maps/place/Okkio/@10.77,106.70,17z/data=!3d10.7758!4d106.7032",
      ),
      fetchImpl,
    );
    expect(reading).toMatchObject({ name: "Okkio", exact: true });
    expect(calls).toEqual([]);
  });

  it("follows an iPhone short link one hop and stops", async () => {
    const { fetchImpl, calls } = redirects({
      "https://maps.app.goo.gl/":
        "https://maps.google.com?q=Tacolicious,+2250+Chestnut+St&ftid=0x1:0x2",
    });
    const reading = await readGoogleLink(
      new URL("https://maps.app.goo.gl/tVSU?g_st=ic"),
      fetchImpl,
    );
    expect(reading).toMatchObject({ name: "Tacolicious", lat: null });
    expect(calls).toHaveLength(1);
  });

  it("follows a share.google link past its token to the search that names the place", async () => {
    const { fetchImpl, calls } = redirects({
      "https://share.google/": "https://www.google.com/share.google?q=pjv7BJoghZhjNhHfG",
      "https://www.google.com/share.google":
        "https://www.google.com/search?q=11+Garmentory&kgmid=/g/1",
    });
    const reading = await readGoogleLink(
      new URL("https://share.google/pjv7BJoghZhjNhHfG"),
      fetchImpl,
    );
    expect(reading.name).toBe("11 Garmentory");
    expect(calls).toHaveLength(2);
  });

  it("reads the address an anti-bot page interrupted, without loading it", async () => {
    const { fetchImpl, calls } = redirects({
      "https://maps.app.goo.gl/":
        "https://www.google.com/sorry/index?continue=https://www.google.com/maps/place/Okkio/@10.77,106.70,17z&q=EgQgAQ",
    });
    const reading = await readGoogleLink(new URL("https://maps.app.goo.gl/x"), fetchImpl);
    expect(reading).toMatchObject({ name: "Okkio", exact: false });
    expect(calls).toHaveLength(1);
  });

  it("stops at pages, other sites and network errors, keeping what it has", async () => {
    const page = redirects({
      "https://share.google/": "https://www.google.com/share.google?q=t",
      "https://www.google.com/share.google": 200,
    });
    expect(
      (await readGoogleLink(new URL("https://share.google/t"), page.fetchImpl)).name,
    ).toBeNull();

    const away = redirects({ "https://maps.app.goo.gl/": "https://evil.example/maps/place/Trap" });
    expect(
      (await readGoogleLink(new URL("https://maps.app.goo.gl/x"), away.fetchImpl)).name,
    ).toBeNull();

    const offline = vi.fn(async () => {
      throw new TypeError("network");
    }) as unknown as typeof fetch;
    expect(await readGoogleLink(new URL("https://maps.app.goo.gl/x"), offline)).toMatchObject({
      name: null,
    });
  });
});

describe("review fixes", () => {
  it("keeps an encoded slash inside a name", () => {
    const reading = readGoogleUrl(
      "https://www.google.com/maps/place/46%2F8+L%C3%AA+Th%C3%A1nh+T%C3%B4n,+Qu%E1%BA%ADn+1/@10.7782,106.7032,17z/data=!3d10.7782!4d106.7032",
    );
    expect(reading.name).toBe("46/8 Lê Thánh Tôn");
    expect(readGoogleUrl("https://www.google.com/maps/place/Bar+%2F+Kitchen/@1,2,3z").name).toBe(
      "Bar / Kitchen",
    );
  });

  it("never takes a Google id as a name, and reads loc: and labelled points", () => {
    expect(
      readGoogleUrl("https://www.google.com/maps/place/?q=place_id:ChIJN1t_tDeuEmsRUsoyG83frY4")
        .name,
    ).toBeNull();
    expect(readGoogleUrl("https://maps.google.com/?q=loc:10.77,106.69")).toMatchObject({
      name: null,
      lat: 10.77,
      lng: 106.69,
      exact: true,
    });
    expect(readGoogleUrl("https://maps.google.com/?q=10.77,106.69(My+Hotel)")).toMatchObject({
      name: "My Hotel",
      lat: 10.77,
      exact: true,
    });
  });

  it("reads the last stop of a directions link and its pin", () => {
    expect(
      readGoogleUrl(
        "https://www.google.com/maps/dir//Win+Villa+Coffee,+5+Khe+Sanh/@11.9,108.4,17z/data=!4m8!4m7!1m0!1m5!1m1!1s0x1:0x2!2m2!1d108.43!2d11.94",
      ),
    ).toMatchObject({ name: "Win Villa Coffee", lat: 11.94, lng: 108.43, exact: true });
  });

  it("knows consent, anti-bot and g.page links are Google's", () => {
    for (const link of [
      "https://consent.google.com/ml?continue=https://www.google.com/maps/place/Okkio",
      "https://www.google.com/sorry/index?continue=https://www.google.com/maps/place/Okkio",
      "https://g.page/some-cafe",
    ]) {
      expect(isGoogleLink(new URL(link)), link).toBe(true);
    }
  });

  it("fetches only Google's short links, never full Google pages or look-alike domains", async () => {
    const { fetchImpl, calls } = redirects({});
    for (const link of [
      "https://www.google.com/maps/@10.77,106.70,15z",
      "https://maps.google.com/?cid=123",
      "https://google.co.no/share.google?q=x",
      "http://maps.app.goo.gl/x",
    ]) {
      await readGoogleLink(new URL(link), fetchImpl);
    }
    expect(calls).toEqual([]);
  });

  it("stops when a link redirects to itself", async () => {
    const { fetchImpl, calls } = redirects({
      "https://maps.app.goo.gl/": "https://maps.app.goo.gl/loop",
    });
    await readGoogleLink(new URL("https://maps.app.goo.gl/loop"), fetchImpl);
    expect(calls).toHaveLength(1);
  });

  it("finds a link inside pasted text", () => {
    expect(splitLink("Win Villa Coffee https://maps.app.goo.gl/abc")).toEqual({
      url: "https://maps.app.goo.gl/abc",
      rest: "Win Villa Coffee",
    });
    expect(splitLink("(see https://maps.google.com/?q=10.77,106.69(My+Hotel))")?.url).toBe(
      "https://maps.google.com/?q=10.77,106.69(My+Hotel)",
    );
    expect(splitLink("just words")).toBeNull();
  });
});
