// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleApi } from "@/server/api";
import type { D1Database } from "@/server/db";
import type { TripStateResponse } from "@/lib/model";
import { buildSaigonImport, parseSaigonBackup } from "@/lib/saigon-import";
import { SEED_PLACES } from "@/lib/saigon-seed";
import { localD1 } from "@/test/local-d1";

const ORIGIN = "https://wayfare.test";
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

const seedWithBranches = SEED_PLACES.find((p) => p.branches?.length)!;
const seedPlain = SEED_PLACES.find((p) => !p.branches?.length)!;

const backup = {
  app: "saigon-travel-companion",
  schemaVersion: 1,
  exportedAt: "2026-12-20T00:00:00Z",
  data: {
    favorites: [seedPlain.id, "custom-1", "missing"],
    visited: [seedWithBranches.id],
    customPlaces: [
      {
        id: "custom-1",
        name: "Aunt's pho stall",
        category: "food",
        sourceUrl: "not a url",
        sourceLabel: "Added on this phone",
        note: "Cash only",
        custom: true,
      },
    ],
    days: [
      {
        id: "day-1",
        label: "Day 1 · 25 December",
        start: "airport",
        items: [
          { id: "a", text: "Land at SGN", time: "14:30", done: true },
          { id: "b", point: "hotel", time: "15:30", notes: "Check in" },
          {
            id: "c",
            placeId: seedWithBranches.id,
            branchId: seedWithBranches.branches![0]!.id,
            slot: "coffee",
          },
          { id: "d", placeId: "gone-place" },
        ],
      },
      {
        id: "day-2",
        label: "Day 2 · 26 December",
        items: [{ id: "e", placeId: "custom-1", slot: "lunch" }],
      },
      {
        id: "day-3",
        label: "Day 3 · 27 December",
        start: "hotel",
        items: [{ id: "f", point: "airport" }],
      },
    ],
    packing: [{ label: "Passport", category: "Documents", done: true }, { label: "Umbrella" }],
    walkLimitKm: 1.5,
  },
};

describe("Saigon backup import", () => {
  it("rejects files that aren't Saigon backups", () => {
    expect(parseSaigonBackup("nope")).toEqual({
      ok: false,
      reason: "This file is not valid JSON.",
    });
    expect(parseSaigonBackup(JSON.stringify({ app: "other" })).ok).toBe(false);
  });

  it("maps places, days, stops, visited, starred and packing", () => {
    const parsed = parseSaigonBackup(JSON.stringify(backup));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const result = buildSaigonImport(parsed.data);
    const { bundle } = result;

    expect(bundle).toMatchObject({
      startDate: "2026-12-25",
      endDate: "2026-12-27",
      currencies: { VN: "VND" },
    });
    expect(bundle.destinations[0]).toMatchObject({ countryCode: "VN", city: "Ho Chi Minh City" });
    // Seed places + 1 custom + hotel + airport.
    expect(bundle.places).toHaveLength(SEED_PLACES.length + 3);
    expect(result.counts).toMatchObject({ days: 3, stops: 5, checklist: 2, skippedStops: 1 });

    const branched = bundle.places.find((p) => p["name"] === seedWithBranches.name)!;
    expect(branched["visited"]).toBe(true);
    expect((branched["branches"] as unknown[]).length).toBe(seedWithBranches.branches!.length);

    const custom = bundle.places.find((p) => p["name"] === "Aunt's pho stall")!;
    expect(custom).toMatchObject({
      category: "food",
      note: "Cash only",
      sourceUrl: null,
      factsSource: "traveller",
    });

    const hotel = bundle.places.find((p) => p["category"] === "stay")!;
    const airport = bundle.places.find((p) => p["category"] === "transport")!;
    expect(hotel).toMatchObject({
      lat: 10.7683,
      lng: 106.69425,
      factsSource: "saigon-app",
      fetchedOn: "2026-12-09",
    });
    expect(bundle.days[0]).toMatchObject({ date: "2026-12-25", startPlaceId: airport["id"] });
    expect(bundle.days[2]).toMatchObject({ date: "2026-12-27", startPlaceId: hotel["id"] });

    const [land, checkIn, coffee] = bundle.stops;
    expect(land).toMatchObject({ kind: "note", text: "Land at SGN", time: "14:30", done: true });
    expect(checkIn).toMatchObject({ kind: "place", placeId: hotel["id"], notes: "Check in" });
    expect(coffee).toMatchObject({
      placeId: branched["id"],
      branchId: seedWithBranches.branches![0]!.id,
      slot: "coffee",
    });

    expect(result.starred).toEqual([
      bundle.places.find((p) => p["name"] === seedPlain.name)!["id"],
      custom["id"],
    ]);
    expect(bundle.checklist[0]).toMatchObject({
      label: "Passport",
      category: "Documents",
      done: true,
    });
    expect(result.walkLimitKm).toBe(1.5);
  });

  it("is accepted by the server as a whole trip", async () => {
    const parsed = parseSaigonBackup(JSON.stringify(backup));
    if (!parsed.ok) throw new Error(parsed.reason);
    const { bundle, counts } = buildSaigonImport(parsed.data);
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
    const rows = ((await state.json()) as TripStateResponse).rows!;
    expect(rows.place).toHaveLength(counts.places);
    expect(rows.stop).toHaveLength(counts.stops);
    expect(rows.day).toHaveLength(3);
  });
});
