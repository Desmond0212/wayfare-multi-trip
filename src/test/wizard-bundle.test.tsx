// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  buildTripBundle,
  checkWizard,
  datesBetween,
  defaultChecklist,
  splitDays,
  stopsOf,
  suggestTitle,
  type WizardInput,
} from "@/components/wizard/bundle";
import type { TripStateResponse } from "@/lib/model";
import { handleApi } from "@/server/api";
import type { D1Database } from "@/server/db";
import { localD1 } from "@/test/local-d1";

const ORIGIN = "https://wayfare.test";

const japanKorea: WizardInput = {
  countries: [
    {
      key: "c-jp",
      countryCode: "JP",
      cities: [
        { key: "tokyo", city: "Tokyo", lat: 35.68, lng: 139.76, osmRef: "R1543125" },
        { key: "kyoto", city: "Kyoto", lat: 35.01, lng: 135.77, osmRef: "R357794" },
      ],
    },
    { key: "c-kr", countryCode: "KR", cities: [] },
  ],
  startDate: "2027-03-01",
  endDate: "2027-03-07",
  undatedDays: 0,
  dayStops: [],
  title: "Spring in Asia",
  travellers: 2,
  currencies: { JP: "JPY", KR: "KRW" },
};

describe("wizard helpers", () => {
  it("lists every date, and nothing when reversed", () => {
    expect(datesBetween("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
    expect(datesBetween("2027-01-02", "2027-01-01")).toEqual([]);
    expect(datesBetween(null, "2027-01-01")).toEqual([]);
  });

  it("splits days evenly over the stops, in order", () => {
    expect(splitDays(7, ["a", "b"])).toEqual(["a", "a", "a", "a", "b", "b", "b"]);
    expect(splitDays(2, ["a", "b", "c"])).toEqual(["a", "b"]);
    expect(splitDays(3, [])).toEqual([]);
  });

  it("turns countries into stops, one per city or one for a country without cities", () => {
    expect(stopsOf(japanKorea.countries).map((s) => s.city ?? s.countryCode)).toEqual([
      "Tokyo",
      "Kyoto",
      "KR",
    ]);
    expect(suggestTitle(stopsOf(japanKorea.countries))).toBe("Tokyo, Kyoto, South Korea");
  });

  it("names the plug types when every country is known", () => {
    expect(defaultChecklist(["JP"]).map((i) => i.label)).toContain("Plug adapter (Type A/B)");
    expect(defaultChecklist(["ZZ"]).map((i) => i.label)).toContain(
      "Plug adapter (check the plug type)",
    );
  });

  it("checks destinations, dates and the title", () => {
    expect(checkWizard(japanKorea)).toEqual([]);
    expect(
      checkWizard({ ...japanKorea, countries: [], title: " ", endDate: "2027-02-01" }),
    ).toEqual(["no-destination", "end-before-start", "no-title"]);
    expect(checkWizard({ ...japanKorea, endDate: "2027-12-01" })).toContain("too-many-days");
  });
});

describe("buildTripBundle", () => {
  let n = 0;
  const ids = () => `id-${++n}`;

  it("builds destinations, dated days split over the stops, and a checklist", () => {
    const bundle = buildTripBundle(japanKorea, ids);
    expect(bundle.title).toBe("Spring in Asia");
    expect(bundle.destinations.map((d) => [d.countryCode, d.city, d.position])).toEqual([
      ["JP", "Tokyo", 1],
      ["JP", "Kyoto", 2],
      ["KR", null, 3],
    ]);
    expect(bundle.destinations[0]).toMatchObject({ lat: 35.68, lng: 139.76, osmRef: "R1543125" });
    expect(bundle.days).toHaveLength(7);
    expect(bundle.days[0]!.date).toBe("2027-03-01");
    expect(bundle.days[6]!.date).toBe("2027-03-07");
    const [tokyo, kyoto, korea] = bundle.destinations.map((d) => d.id);
    expect(bundle.days.map((d) => d.destinationId)).toEqual([
      tokyo,
      tokyo,
      tokyo,
      kyoto,
      kyoto,
      korea,
      korea,
    ]);
    expect(bundle.checklist.length).toBeGreaterThan(3);
    expect(
      new Set([...bundle.days, ...bundle.destinations, ...bundle.checklist].map((r) => r.id)).size,
    ).toBe(bundle.days.length + bundle.destinations.length + bundle.checklist.length);
  });

  it("follows the per-day choices and makes undated days when dates aren't decided", () => {
    const bundle = buildTripBundle(
      {
        ...japanKorea,
        startDate: null,
        endDate: null,
        undatedDays: 3,
        dayStops: ["c-kr", "tokyo", "c-kr"],
      },
      ids,
    );
    expect(bundle.startDate).toBeNull();
    expect(bundle.days.map((d) => d.date)).toEqual([null, null, null]);
    const korea = bundle.destinations[2]!.id;
    expect(bundle.days.map((d) => d.destinationId)).toEqual([
      korea,
      bundle.destinations[0]!.id,
      korea,
    ]);
  });
});

describe("the server accepts a wizard bundle", () => {
  let db: D1Database;
  let dispose: () => Promise<void>;
  let cookie = "";

  beforeAll(async () => {
    ({ db, dispose } = await localD1());
    const response = await handleApi(
      new Request(`${ORIGIN}/api/auth/dev?as=alex`, { method: "POST" }),
      { DB: db },
      { dev: true },
    );
    cookie = response.headers.get("set-cookie")!.split(";")[0]!;
  });
  afterAll(async () => dispose());

  it("creates the trip with every row", async () => {
    const bundle = buildTripBundle(japanKorea);
    const created = await handleApi(
      new Request(`${ORIGIN}/api/trips`, {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify(bundle),
      }),
      { DB: db },
      { dev: true },
    );
    const body = (await created.json()) as { id?: string; error?: string };
    expect(body.error).toBeUndefined();
    expect(created.status).toBe(201);
    const state = await handleApi(
      new Request(`${ORIGIN}/api/trips/${body.id}/state?since=0`, { headers: { cookie } }),
      { DB: db },
      { dev: true },
    );
    const json = (await state.json()) as TripStateResponse;
    expect(json.rows!.destination).toHaveLength(3);
    expect(json.rows!.day).toHaveLength(7);
    expect(json.rows!.checklist).toHaveLength(bundle.checklist.length);
  });
});
