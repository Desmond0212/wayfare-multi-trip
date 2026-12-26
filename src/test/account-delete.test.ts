// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleApi } from "@/server/api";
import type { D1Database } from "@/server/db";
import { localD1 } from "@/test/local-d1";

type Who = "alex" | "mei" | "sam";
const ORIGIN = "https://wayfare.test";
let db: D1Database;
let photosDb: D1Database;
let dispose: () => Promise<void>;
const cookies: Record<string, string> = {};

async function signIn(who: Who) {
  const response = await handleApi(
    new Request(`${ORIGIN}/api/auth/dev?as=${who}`, { method: "POST" }),
    { DB: db },
    { dev: true },
  );
  cookies[who] = response.headers.get("set-cookie")!.split(";")[0]!;
}

beforeAll(async () => {
  ({ db, photosDb, dispose } = await localD1());
  await signIn("alex");
  await signIn("mei");
  await signIn("sam");
});
afterAll(async () => dispose());

async function api<T = Record<string, unknown>>(
  who: Who,
  path: string,
  init: { method?: string; body?: unknown; raw?: BodyInit; headers?: Record<string, string> } = {},
) {
  const headers = new Headers(init.headers);
  headers.set("cookie", cookies[who]!);
  let body: BodyInit | undefined = init.raw;
  if (init.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(init.body);
  }
  const response = await handleApi(
    new Request(`${ORIGIN}${path}`, {
      method: init.method ?? "GET",
      headers,
      ...(body ? { body } : {}),
    }),
    { DB: db, PHOTOS_DB: photosDb },
    { dev: true },
  );
  const parsed = (response.headers.get("content-type") ?? "").includes("json")
    ? await response.clone().json()
    : null;
  return { status: response.status, body: parsed as T, response };
}

async function newTrip(who: Who) {
  const destinationId = crypto.randomUUID();
  const { status, body } = await api<{ id: string }>(who, "/api/trips", {
    method: "POST",
    body: {
      title: `${who}'s trip`,
      destinations: [{ id: destinationId, countryCode: "JP", city: "Tokyo", position: 1 }],
      days: [{ id: crypto.randomUUID(), date: "2027-03-12", destinationId, position: 1 }],
      checklist: [{ id: crypto.randomUUID(), label: "Passport", done: false, position: 1 }],
    },
  });
  expect(status).toBe(201);
  return body.id;
}

async function invite(owner: Who, joiner: Who, tripId: string, role: "editor" | "viewer") {
  const link = await api<{ token: string }>(owner, `/api/trips/${tripId}/links`, {
    method: "POST",
    body: { role },
  });
  expect(
    (await api(joiner, `/api/invites/${link.body.token}/accept`, { method: "POST" })).status,
  ).toBe(200);
}

async function addPhoto(who: Who, tripId: string) {
  const upload = await api<{ id: string }>(who, `/api/trips/${tripId}/photos?width=10&height=8`, {
    method: "POST",
    raw: new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]),
    headers: { "content-type": "image/webp" },
  });
  expect(upload.status).toBe(201);
  return upload.body.id;
}

const count = async (database: D1Database, sql: string, ...values: unknown[]) =>
  (await database
    .prepare(sql)
    .bind(...values)
    .first<{ n: number }>())!.n;

describe("deleting a trip", () => {
  it("removes the trip, everything in it and its photos", async () => {
    const tripId = await newTrip("alex");
    await addPhoto("alex", tripId);
    expect((await api("alex", `/api/trips/${tripId}`, { method: "DELETE" })).status).toBe(200);
    for (const table of ["day", "checklist_item", "photo", "trip_member", "trip_destination"]) {
      expect(await count(db, `SELECT COUNT(*) AS n FROM ${table} WHERE trip_id = ?`, tripId)).toBe(
        0,
      );
    }
    expect(await count(db, "SELECT COUNT(*) AS n FROM trip WHERE id = ?", tripId)).toBe(0);
    expect(
      await count(photosDb, "SELECT COUNT(*) AS n FROM photo_blob WHERE trip_id = ?", tripId),
    ).toBe(0);
  });
});

describe("deleting an account", () => {
  it("removes personal data, deletes solo trips and hands shared ones on", async () => {
    const me = await api<{ user: { id: string } }>("alex", "/api/me");
    const alexId = me.body.user.id;

    const solo = await newTrip("alex");
    await addPhoto("alex", solo);
    const shared = await newTrip("alex");
    await invite("alex", "mei", shared, "viewer");
    const together = await newTrip("alex");
    await invite("alex", "sam", together, "editor");
    await invite("alex", "mei", together, "viewer");
    const { members } = (
      await api<{ members: { userId: string; name: string }[] }>(
        "alex",
        `/api/trips/${together}/state?since=0`,
      )
    ).body;
    const mei = members.find((m) => m.name.startsWith("Mei"))!.userId;
    await api("alex", `/api/trips/${together}/members/${mei}`, {
      method: "PUT",
      body: { role: "owner" },
    });
    const meis = await newTrip("mei");
    await invite("mei", "alex", meis, "editor");

    const gone = await api("alex", "/api/me", { method: "DELETE" });
    expect(gone.status).toBe(200);
    expect(gone.response.headers.get("set-cookie")).toMatch(/Max-Age=0/i);
    expect((await api("alex", "/api/me")).status).toBe(401);

    expect(await count(db, "SELECT COUNT(*) AS n FROM trip WHERE id = ?", solo)).toBe(0);
    expect(
      await count(photosDb, "SELECT COUNT(*) AS n FROM photo_blob WHERE trip_id = ?", solo),
    ).toBe(0);

    const sharedState = await api<{ myRole: string }>("mei", `/api/trips/${shared}/state?since=0`);
    expect(sharedState.status).toBe(200);
    expect(sharedState.body.myRole).toBe("owner");
    // With another admin on it, a trip simply goes on: nobody is made one.
    const togetherState = await api<{ members: unknown[] }>(
      "sam",
      `/api/trips/${together}/state?since=0`,
    );
    expect(togetherState.body.members).toEqual([
      expect.objectContaining({ name: "Sam Tester", role: "editor" }),
      expect.objectContaining({ name: "Mei Tester", role: "owner", mainAdmin: true }),
    ]);

    expect(await count(db, "SELECT COUNT(*) AS n FROM trip_member WHERE user_id = ?", alexId)).toBe(
      0,
    );
    expect(await count(db, "SELECT COUNT(*) AS n FROM session WHERE user_id = ?", alexId)).toBe(0);
    const row = await db
      .prepare("SELECT name, email, google_sub, avatar_url FROM user WHERE id = ?")
      .bind(alexId)
      .first();
    expect(row).toEqual({ name: "Former member", email: null, google_sub: null, avatar_url: null });

    // Signing in again starts a fresh, empty account.
    await signIn("alex");
    const again = await api<{ user: { id: string } }>("alex", "/api/me");
    expect(again.body.user.id).not.toBe(alexId);
    expect((await api<{ trips: unknown[] }>("alex", "/api/trips")).body.trips).toEqual([]);
  });
});
