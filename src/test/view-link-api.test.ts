// @vitest-environment node
/** What links give someone without an account: view-only ones the plan, edit ones nothing. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { handleApi } from "@/server/api";
import type { D1Database } from "@/server/db";
import type { TripStateResponse } from "@/lib/model";
import { localD1 } from "@/test/local-d1";

const ORIGIN = "https://wayfare.test";
type Who = "alex" | "mei" | null;

let db: D1Database;
let photosDb: D1Database;
let dispose: () => Promise<void>;
const cookies: Record<string, string> = {};
const id = () => crypto.randomUUID();

async function api<T = Record<string, unknown>>(
  who: Who,
  path: string,
  init: { method?: string; body?: unknown; raw?: BodyInit; type?: string } = {},
): Promise<{ status: number; body: T; text: string; response: Response }> {
  const headers = new Headers();
  if (who) headers.set("cookie", cookies[who]!);
  if (init.body !== undefined) headers.set("content-type", "application/json");
  if (init.type) headers.set("content-type", init.type);
  const response = await handleApi(
    new Request(`${ORIGIN}${path}`, {
      method: init.method ?? "GET",
      headers,
      body: init.raw ?? (init.body !== undefined ? JSON.stringify(init.body) : null),
    }),
    { DB: db, PHOTOS_DB: photosDb },
    { dev: true },
  );
  const text = await response.clone().text();
  const json = (response.headers.get("content-type") ?? "").includes("json");
  return { status: response.status, body: (json ? JSON.parse(text) : null) as T, text, response };
}

const ops = (who: Who, tripId: string, list: unknown[]) =>
  api(who, `/api/trips/${tripId}/ops`, { method: "POST", body: { ops: list } });

async function link(tripId: string, role: "editor" | "viewer") {
  const made = await api<{ token: string }>("alex", `/api/trips/${tripId}/links`, {
    method: "POST",
    body: { role },
  });
  expect(made.status).toBe(201);
  return made.body.token;
}

beforeAll(async () => {
  ({ db, photosDb, dispose } = await localD1());
  for (const who of ["alex", "mei"] as const) {
    const signedIn = await api(null, `/api/auth/dev?as=${who}`, { method: "POST" });
    cookies[who] = signedIn.response.headers.get("set-cookie")!.split(";")[0]!;
  }
});
afterAll(async () => dispose());

let tripId: string;
let photoId: string;
let gone: string;

/** A trip of Alex's with Mei on it, and one of everything the group might want kept to itself. */
beforeEach(async () => {
  const destinationId = id();
  const dayId = id();
  const made = await api<{ id: string }>("alex", "/api/trips", {
    method: "POST",
    body: {
      title: "Tokyo in spring",
      startDate: "2027-03-12",
      endDate: "2027-03-13",
      travellers: 2,
      destinations: [
        { id: destinationId, countryCode: "JP", city: "Tokyo", lat: 35.7, lng: 139.8, position: 1 },
      ],
      days: [{ id: dayId, date: "2027-03-12", destinationId, position: 1 }],
      checklist: [{ id: id(), label: "Group passports", done: false, position: 1 }],
    },
  });
  tripId = made.body.id;
  const token = await link(tripId, "editor");
  expect((await api("mei", `/api/invites/${token}/accept`, { method: "POST" })).status).toBe(200);

  const placeId = id();
  gone = id();
  const stopId = id();
  const place = (name: string) => ({ name, category: "food", destinationId });
  await ops("alex", tripId, [
    { op: "put", type: "place", id: placeId, fields: place("Ramen Street") },
    { op: "put", type: "place", id: gone, fields: place("Secret surprise party") },
    {
      op: "put",
      type: "stop",
      id: stopId,
      fields: { dayId, kind: "place", placeId, notes: "Ask for the counter", position: 1 },
    },
  ]);
  await ops("mei", tripId, [
    { op: "put", type: "comment", id: id(), fields: { body: "Mum hates ramen", stopId } },
    {
      op: "put",
      type: "checklist",
      id: id(),
      fields: { label: "My medicine", personal: true, done: false, position: 1 },
    },
    { op: "del", type: "place", id: gone },
  ]);
  const upload = await api<{ id: string }>(
    "mei",
    `/api/trips/${tripId}/photos?placeId=${placeId}&width=2&height=2`,
    { method: "POST", raw: new Uint8Array([1, 2, 3, 4]), type: "image/webp" },
  );
  photoId = upload.body.id;

  // The group really has what the tests below look for in the wrong place.
  const { body } = await api<TripStateResponse>("mei", `/api/trips/${tripId}/state`);
  expect(body.rows?.comment?.map((c) => c.body)).toEqual(["Mum hates ramen"]);
  expect(body.rows?.checklist?.map((c) => c.label).sort()).toEqual([
    "Group passports",
    "My medicine",
  ]);
  expect(body.rows?.photo).toHaveLength(1);
  const deleted = await db.prepare("SELECT name, deleted FROM place WHERE id = ?").bind(gone);
  expect(await deleted.first()).toEqual({ name: "Secret surprise party", deleted: 1 });
});

describe("an edit link without an account", () => {
  it("says who sent it, and nothing about the trip", async () => {
    const token = await link(tripId, "editor");
    const look = await api(null, `/api/invites/${token}`);
    expect(look.status).toBe(200);
    expect(look.body).toEqual({ role: "editor", inviterName: "Alex Tester" });
  });

  it("opens nothing until they sign in", async () => {
    const token = await link(tripId, "editor");
    for (const path of ["state", `photos/${photoId}`]) {
      const view = await api(null, `/api/view/${token}/${path}`);
      expect(view.status).toBe(401);
      expect(view.body).toEqual({ error: "sign-in-needed" });
    }
    const accept = await api(null, `/api/invites/${token}/accept`, { method: "POST" });
    expect(accept.status).toBe(401);
    expect((await api(null, `/api/trips/${tripId}/state`)).status).toBe(401);
  });

  it("shows the invite in full, and lets them join, once signed in", async () => {
    const token = await link(tripId, "editor");
    const look = await api("mei", `/api/invites/${token}`);
    expect(look.body).toMatchObject({ title: "Tokyo in spring", role: "editor", memberCount: 2 });
  });
});

describe("a view-only link without an account", () => {
  it("shows the plan, places and photos", async () => {
    const token = await link(tripId, "viewer");
    expect((await api(null, `/api/invites/${token}`)).body).toEqual({ role: "viewer", tripId });

    const { status, body } = await api<TripStateResponse>(null, `/api/view/${token}/state`);
    expect(status).toBe(200);
    expect(body.trip).toMatchObject({ id: tripId, title: "Tokyo in spring" });
    expect(body.myRole).toBe("viewer");
    expect(body.rows?.destination?.map((d) => d.city)).toEqual(["Tokyo"]);
    expect(body.rows?.day).toHaveLength(1);
    expect(body.rows?.place?.map((p) => p.name)).toEqual(["Ramen Street"]);
    expect(body.rows?.stop?.map((s) => s.notes)).toEqual(["Ask for the counter"]);

    const photo = await api(null, `/api/view/${token}/photos/${photoId}`);
    expect(photo.status).toBe(200);
    expect(photo.response.headers.get("content-type")).toBe("image/webp");
    expect((await photo.response.arrayBuffer()).byteLength).toBe(4);
  });

  it("leaves out the group, comments, checklists, and what was deleted", async () => {
    const token = await link(tripId, "viewer");
    const state = await api<TripStateResponse>(null, `/api/view/${token}/state?since=1`);
    expect(Object.keys(state.body.rows ?? {}).sort()).toEqual([
      "day",
      "destination",
      "photo",
      "place",
      "stop",
    ]);
    expect(state.body.members).toEqual([
      expect.objectContaining({ userId: "owner", name: "Alex Tester", avatarUrl: null }),
    ]);
    expect(state.body).not.toHaveProperty("viewLinkOn");
    const people = await db.prepare("SELECT id, email FROM user").all<Record<string, string>>();
    const secrets = [
      "Mei",
      "Mum hates ramen",
      "Group passports",
      "My medicine",
      "Secret surprise party",
      gone,
      ...people.results.flatMap((p) => [p["id"]!, p["email"]!]),
    ];
    for (const secret of secrets) expect(state.text).not.toContain(secret);
  });

  it("stops showing a photo that was deleted, or whose place was", async () => {
    const token = await link(tripId, "viewer");
    const upload = async () => {
      const placeId = id();
      const fields = { name: "Bar", category: "food" };
      await ops("mei", tripId, [{ op: "put", type: "place", id: placeId, fields }]);
      const path = `/api/trips/${tripId}/photos?placeId=${placeId}&width=2&height=2`;
      const raw = new Uint8Array([5, 6]);
      const { body } = await api<{ id: string }>("mei", path, {
        method: "POST",
        raw,
        type: "image/webp",
      });
      return { placeId, photo: body.id };
    };
    const [one, two] = [await upload(), await upload()];
    const status = async (photo: string) =>
      (await api(null, `/api/view/${token}/photos/${photo}`)).status;
    expect([await status(one.photo), await status(two.photo)]).toEqual([200, 200]);
    await ops("mei", tripId, [
      { op: "del", type: "photo", id: one.photo },
      { op: "del", type: "place", id: two.placeId },
    ]);
    expect([await status(one.photo), await status(two.photo)]).toEqual([404, 404]);
    const { body } = await api<TripStateResponse>(null, `/api/view/${token}/state`);
    expect(body.rows?.photo?.map((p) => p.id)).toEqual([photoId]);
  });

  it("answers briefly while nothing changed", async () => {
    const token = await link(tripId, "viewer");
    const first = await api<TripStateResponse>(null, `/api/view/${token}/state`);
    const version = first.body.version;
    const again = await api(null, `/api/view/${token}/state?since=${version}`);
    expect(again.body).toEqual({ version, unchanged: true });
  });

  it("changes nothing: there is no way to write", async () => {
    const token = await link(tripId, "viewer");
    for (const method of ["POST", "PUT", "DELETE"]) {
      expect((await api(null, `/api/view/${token}/state`, { method })).status).toBe(404);
      expect((await api(null, `/api/view/${token}/ops`, { method })).status).toBe(404);
    }
    expect((await ops(null, tripId, [{ op: "trip", fields: { title: "x" } }])).status).toBe(401);
  });

  it("opens only its own trip's photos", async () => {
    const other = await api<{ id: string }>("alex", "/api/trips", {
      method: "POST",
      body: { title: "Another trip", destinations: [{ id: id(), countryCode: "TH", position: 1 }] },
    });
    const token = await link(other.body.id, "viewer");
    expect((await api(null, `/api/view/${token}/photos/${photoId}`)).status).toBe(404);
  });

  it("stops at once when it's turned off, replaced, or the trip is deleted", async () => {
    const first = await link(tripId, "viewer");
    const second = await link(tripId, "viewer");
    const statuses = async (token: string) => [
      (await api(null, `/api/invites/${token}`)).status,
      (await api(null, `/api/view/${token}/state`)).status,
      (await api(null, `/api/view/${token}/photos/${photoId}`)).status,
    ];
    expect(await statuses(first)).toEqual([404, 404, 404]);
    expect(await statuses(second)).toEqual([200, 200, 200]);
    await api("alex", `/api/trips/${tripId}/links/viewer`, { method: "DELETE" });
    expect(await statuses(second)).toEqual([404, 404, 404]);
    const third = await link(tripId, "viewer");
    await api("alex", `/api/trips/${tripId}`, { method: "DELETE" });
    expect(await statuses(third)).toEqual([404, 404, 404]);
    expect(await statuses("x".repeat(43))).toEqual([404, 404, 404]);
  });
});

describe("what the group is told", () => {
  it("tells everyone on the trip whether the view-only link is on", async () => {
    const seen = async (since: number) =>
      (await api<TripStateResponse>("mei", `/api/trips/${tripId}/state?since=${since}`)).body;
    const before = await seen(0);
    expect(before.viewLinkOn).toBe(false);
    await link(tripId, "viewer");
    const on = await seen(before.version);
    expect(on.viewLinkOn).toBe(true);
    await api("alex", `/api/trips/${tripId}/links/viewer`, { method: "DELETE" });
    expect((await seen(on.version)).viewLinkOn).toBe(false);
  });

  it("keeps the old link when a new one can't be made in full", async () => {
    const old = await link(tripId, "viewer");
    const failing = {
      ...db,
      batch: (statements: never) => db.batch(statements),
      prepare: (sql: string) =>
        db.prepare(sql.startsWith("UPDATE trip SET version") ? "UPDATE nowhere SET x = ?" : sql),
    } as D1Database;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const answer = await handleApi(
      new Request(`${ORIGIN}/api/trips/${tripId}/links`, {
        method: "POST",
        headers: { cookie: cookies["alex"]!, "content-type": "application/json" },
        body: JSON.stringify({ role: "viewer" }),
      }),
      { DB: failing, PHOTOS_DB: photosDb },
      { dev: true },
    );
    logged.mockRestore();
    expect(answer.status).toBe(500);
    expect((await api(null, `/api/view/${old}/state`)).status).toBe(200);
  });

  it("doesn't take joining for editing", async () => {
    const { body } = await api<TripStateResponse>("alex", `/api/trips/${tripId}/state`);
    const mei = () => body.members!.find((m) => m.name === "Mei Tester")!;
    expect(mei().lastActiveAt).not.toBeNull();
    await api("alex", `/api/trips/${tripId}/members/${mei().userId}`, { method: "DELETE" });
    const token = await link(tripId, "editor");
    await api("mei", `/api/invites/${token}/accept`, { method: "POST" });
    const after = await api<TripStateResponse>("alex", `/api/trips/${tripId}/state`);
    expect(after.body.members!.find((m) => m.name === "Mei Tester")!.lastActiveAt).toBeNull();
  });

  it("lists the first people of each trip on its card", async () => {
    const { body } = await api<{
      trips: { id: string; memberCount: number; members: { name: string }[] }[];
    }>("mei", "/api/trips");
    const card = body.trips.find((t) => t.id === tripId)!;
    expect(card.memberCount).toBe(2);
    expect(card.members.map((m) => m.name)).toEqual(["Alex Tester", "Mei Tester"]);
  });
});
