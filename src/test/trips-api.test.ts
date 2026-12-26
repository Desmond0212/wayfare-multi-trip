// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { handleApi } from "@/server/api";
import type { D1Database } from "@/server/db";
import type { TripStateResponse } from "@/lib/model";
import { localD1 } from "@/test/local-d1";

const ORIGIN = "https://wayfare.test";
let db: D1Database;
let photosDb: D1Database;
let dispose: () => Promise<void>;
const cookies: Record<string, string> = {};

beforeAll(async () => {
  ({ db, photosDb, dispose } = await localD1());
  for (const who of ["alex", "mei"] as const) {
    const response = await handleApi(
      new Request(`${ORIGIN}/api/auth/dev?as=${who}`, { method: "POST" }),
      { DB: db },
      { dev: true },
    );
    cookies[who] = response.headers.get("set-cookie")!.split(";")[0]!;
  }
});
afterAll(async () => dispose());

async function api<T = Record<string, unknown>>(
  who: "alex" | "mei" | null,
  path: string,
  init: { method?: string; body?: unknown; raw?: BodyInit; headers?: Record<string, string> } = {},
): Promise<{ status: number; body: T; response: Response }> {
  const headers = new Headers(init.headers);
  if (who) headers.set("cookie", cookies[who]!);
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
  const type = response.headers.get("content-type") ?? "";
  const parsed = type.includes("json") ? await response.clone().json() : null;
  return { status: response.status, body: parsed as T, response };
}

const id = () => crypto.randomUUID();

async function newTrip(who: "alex" | "mei" = "alex", extra: Record<string, unknown> = {}) {
  const destinationId = id();
  const { status, body } = await api<{ id: string }>(who, "/api/trips", {
    method: "POST",
    body: {
      title: "Tokyo & Osaka",
      startDate: "2027-03-12",
      endDate: "2027-03-14",
      travellers: 2,
      currency: "JPY",
      destinations: [
        {
          id: destinationId,
          countryCode: "JP",
          city: "Tokyo",
          lat: 35.68,
          lng: 139.76,
          position: 1,
        },
      ],
      days: [
        { id: id(), date: "2027-03-12", destinationId, position: 1 },
        { id: id(), date: "2027-03-13", destinationId, position: 2 },
      ],
      checklist: [{ id: id(), label: "Passport", category: "Documents", done: false, position: 1 }],
      ...extra,
    },
  });
  expect(status).toBe(201);
  return { tripId: body.id, destinationId };
}

async function state(who: "alex" | "mei", tripId: string, since = 0) {
  return api<TripStateResponse>(who, `/api/trips/${tripId}/state?since=${since}`);
}

async function ops(who: "alex" | "mei", tripId: string, list: unknown[]) {
  return api<{ version: number; error?: string }>(who, `/api/trips/${tripId}/ops`, {
    method: "POST",
    body: { ops: list },
  });
}

async function invite(tripId: string, role: "editor" | "viewer", joiner: "mei" = "mei") {
  const link = await api<{ token: string }>("alex", `/api/trips/${tripId}/links`, {
    method: "POST",
    body: { role },
  });
  expect(link.status).toBe(201);
  const accepted = await api(joiner, `/api/invites/${link.body.token}/accept`, { method: "POST" });
  expect(accepted.status).toBe(200);
  return link.body.token;
}

describe("creating a trip", () => {
  it("makes the creator the owner and returns everything in the first state", async () => {
    const { tripId } = await newTrip();
    const { status, body } = await state("alex", tripId);
    expect(status).toBe(200);
    expect(body.myRole).toBe("owner");
    expect(body.trip).toMatchObject({ title: "Tokyo & Osaka", currency: "JPY", travellers: 2 });
    expect(body.rows?.day).toHaveLength(2);
    expect(body.rows?.destination?.[0]).toMatchObject({ countryCode: "JP", city: "Tokyo" });
    expect(body.rows?.checklist?.[0]).toMatchObject({
      label: "Passport",
      ownerUserId: null,
      done: false,
    });
    expect(body.members?.map((m) => m.role)).toEqual(["owner"]);
    expect(body.prefs).toEqual({ starred: [], walkLimitKm: 1.2 });
  });

  it("rejects bad input", async () => {
    const noDestination = await api("alex", "/api/trips", {
      method: "POST",
      body: { title: "X", destinations: [] },
    });
    expect(noDestination.status).toBe(400);
    const backwards = await api("alex", "/api/trips", {
      method: "POST",
      body: {
        title: "X",
        startDate: "2027-01-05",
        endDate: "2027-01-01",
        destinations: [{ id: id(), countryCode: "JP" }],
      },
    });
    expect(backwards.body).toEqual({ error: "end-before-start" });
  });

  it("is invisible to people who aren't members", async () => {
    const { tripId } = await newTrip();
    expect((await state("mei", tripId)).status).toBe(404);
    expect((await ops("mei", tripId, [{ op: "trip", fields: { title: "Hacked" } }])).status).toBe(
      404,
    );
  });
});

describe("syncing changes", () => {
  it("returns only what changed since a version, including deletions", async () => {
    const { tripId } = await newTrip();
    const first = await state("alex", tripId);
    const v1 = first.body.version;
    expect((await state("alex", tripId, v1)).body).toEqual({ version: v1, unchanged: true });

    const placeId = id();
    const put = await ops("alex", tripId, [
      {
        op: "put",
        type: "place",
        id: placeId,
        fields: { name: "Ichiran", category: "food", lat: 35.69, lng: 139.7 },
      },
    ]);
    expect(put.status).toBe(200);
    expect(put.body.version).toBe(v1 + 1);

    const changed = await state("alex", tripId, v1);
    expect(changed.body.rows?.place).toHaveLength(1);
    expect(changed.body.rows?.place?.[0]).toMatchObject({
      name: "Ichiran",
      visited: false,
      branches: [],
    });
    expect(changed.body.rows?.day).toBeUndefined();

    // A partial update keeps the other fields.
    await ops("alex", tripId, [
      { op: "put", type: "place", id: placeId, fields: { visited: true } },
    ]);
    const after = await state("alex", tripId, v1 + 1);
    expect(after.body.rows?.place?.[0]).toMatchObject({ name: "Ichiran", visited: true });

    await ops("alex", tripId, [{ op: "del", type: "place", id: placeId }]);
    const gone = await state("alex", tripId, v1 + 2);
    expect(gone.body.rows?.place?.[0]).toMatchObject({ id: placeId, deleted: true });
    // A fresh phone doesn't download tombstones.
    expect((await state("alex", tripId)).body.rows?.place).toBeUndefined();
  });

  it("removes a day's stops with the day", async () => {
    const { tripId } = await newTrip();
    const dayId = (await state("alex", tripId)).body.rows!.day![0]!.id;
    const stopId = id();
    await ops("alex", tripId, [
      {
        op: "put",
        type: "stop",
        id: stopId,
        fields: { dayId, kind: "note", text: "Dinner TBD", position: 1, done: false },
      },
    ]);
    await ops("alex", tripId, [{ op: "del", type: "day", id: dayId }]);
    const rows = (await state("alex", tripId)).body.rows!;
    expect(rows.stop).toBeUndefined();
  });

  it("validates fields and refuses ids that belong to another trip", async () => {
    const a = await newTrip();
    const b = await newTrip();
    const bad = await ops("alex", a.tripId, [
      { op: "put", type: "place", id: id(), fields: { name: "X", category: "spaceport" } },
    ]);
    expect(bad.body).toEqual({ error: "bad-field:place.category" });
    const unknown = await ops("alex", a.tripId, [
      {
        op: "put",
        type: "place",
        id: id(),
        fields: { name: "X", category: "food", trip_id: "other" },
      },
    ]);
    expect(unknown.status).toBe(400);

    const dayOfB = (await state("alex", b.tripId)).body.rows!.day![0]!.id;
    const steal = await ops("alex", a.tripId, [
      { op: "put", type: "day", id: dayOfB, fields: { label: "Mine now" } },
    ]);
    expect(steal.status).toBe(409);
  });

  it("edits trip details", async () => {
    const { tripId } = await newTrip();
    await ops("alex", tripId, [
      { op: "trip", fields: { title: "Japan spring", endDate: "2027-03-20" } },
    ]);
    expect((await state("alex", tripId)).body.trip).toMatchObject({
      title: "Japan spring",
      endDate: "2027-03-20",
    });
  });
});

describe("currency in each country", () => {
  it("saves one currency per country, merging choices and copying them", async () => {
    const { tripId } = await newTrip("alex", { currencies: { JP: "JPY" } });
    expect((await state("alex", tripId)).body.trip?.currencies).toEqual({ JP: "JPY" });

    // Two people choose for different countries at once: both choices stay.
    await ops("alex", tripId, [{ op: "trip", fields: { currencies: { JP: "USD" } } }]);
    await ops("alex", tripId, [{ op: "trip", fields: { currencies: { KR: "KRW" } } }]);
    expect((await state("alex", tripId)).body.trip?.currencies).toEqual({ JP: "USD", KR: "KRW" });

    await invite(tripId, "viewer");
    const copy = await api<{ id: string }>("mei", `/api/trips/${tripId}/copy`, { method: "POST" });
    expect((await state("mei", copy.body.id)).body.trip?.currencies).toEqual({
      JP: "USD",
      KR: "KRW",
    });
  });

  it("starts empty and refuses bad currencies", async () => {
    const { tripId } = await newTrip();
    expect((await state("alex", tripId)).body.trip?.currencies).toEqual({});
    for (const bad of [{ JP: "yen" }, { Japan: "JPY" }, ["JPY"], "JPY", { JP: 1 }]) {
      const result = await ops("alex", tripId, [{ op: "trip", fields: { currencies: bad } }]);
      expect(result.status).toBe(400);
      expect(result.body.error).toBe("bad-field:trip.currencies");
    }
  });
});

describe("sharing", () => {
  it("lets an editor change the plan, and shows them in the trip list", async () => {
    const { tripId } = await newTrip();
    await invite(tripId, "editor");
    const meiState = await state("mei", tripId);
    expect(meiState.body.myRole).toBe("editor");
    expect(meiState.body.members?.map((m) => [m.name, m.role])).toEqual([
      ["Alex Tester", "owner"],
      ["Mei Tester", "editor"],
    ]);
    const put = await ops("mei", tripId, [
      { op: "put", type: "place", id: id(), fields: { name: "Glitch Coffee", category: "cafe" } },
    ]);
    expect(put.status).toBe(200);

    const list = await api<{ trips: { id: string; role: string; ownerName: string }[] }>(
      "mei",
      "/api/trips",
    );
    expect(list.body.trips.find((t) => t.id === tripId)).toMatchObject({
      role: "editor",
      ownerName: "Alex Tester",
    });
    // But editors can't manage sharing.
    expect(
      (await api("mei", `/api/trips/${tripId}/links`, { method: "POST", body: { role: "editor" } }))
        .status,
    ).toBe(403);
  });

  it("keeps viewers read-only, except their own comments and personal checklist", async () => {
    const { tripId } = await newTrip();
    await invite(tripId, "viewer");
    const blocked = await ops("mei", tripId, [
      { op: "put", type: "place", id: id(), fields: { name: "X", category: "food" } },
    ]);
    expect(blocked.status).toBe(403);
    expect((await ops("mei", tripId, [{ op: "trip", fields: { title: "No" } }])).status).toBe(403);

    const shared = (await state("mei", tripId)).body.rows!.checklist![0]!.id;
    expect(
      (
        await ops("mei", tripId, [
          { op: "put", type: "checklist", id: shared, fields: { done: true } },
        ])
      ).status,
    ).toBe(403);

    const mine = id();
    const comment = id();
    const ok = await ops("mei", tripId, [
      {
        op: "put",
        type: "checklist",
        id: mine,
        fields: { label: "My sunscreen", personal: true, done: false, position: 9 },
      },
      { op: "put", type: "comment", id: comment, fields: { body: "Can we add ramen?" } },
    ]);
    expect(ok.status).toBe(200);

    // Personal items stay personal.
    const alexRows = (await state("alex", tripId)).body.rows!;
    expect(alexRows.checklist?.map((c) => c.label)).toEqual(["Passport"]);
    expect(alexRows.comment?.[0]).toMatchObject({ body: "Can we add ramen?" });
    // Alex can't edit Mei's comment, but as owner can remove it.
    expect(
      (
        await ops("alex", tripId, [
          { op: "put", type: "comment", id: comment, fields: { body: "edited" } },
        ])
      ).status,
    ).toBe(403);
    expect((await ops("alex", tripId, [{ op: "del", type: "comment", id: comment }])).status).toBe(
      200,
    );
  });

  it("takes a new line or comment again when the phone missed the first answer", async () => {
    const { tripId } = await newTrip();
    const stop = (await state("alex", tripId)).body.rows!.stop?.[0]?.id ?? null;
    const [line, comment, later] = [id(), id(), id()];
    const first = [
      {
        op: "put",
        type: "checklist",
        id: line,
        fields: { label: "K-ETA for South Korea", personal: true, done: true, position: 3 },
      },
      { op: "put", type: "comment", id: comment, fields: { body: "Noted", stopId: stop } },
    ];
    expect((await ops("alex", tripId, first)).status).toBe(200);
    // The same again, with something typed since. Nothing may be lost.
    const again = await ops("alex", tripId, [
      ...first,
      { op: "put", type: "checklist", id: later, fields: { label: "Adapter", position: 4 } },
    ]);
    expect(again.status).toBe(200);
    const rows = (await state("alex", tripId)).body.rows!;
    expect(rows.checklist!.filter((c) => c.id === line)).toHaveLength(1);
    expect(rows.checklist!.some((c) => c.id === later)).toBe(true);

    // Still refused: showing a private line to everyone, hiding a shared one, moving a comment.
    for (const change of [
      { op: "put", type: "checklist", id: line, fields: { personal: false } },
      { op: "put", type: "checklist", id: later, fields: { personal: true } },
      { op: "put", type: "comment", id: comment, fields: { placeId: id() } },
    ])
      expect((await ops("alex", tripId, [change])).status).toBe(400);
  });

  it("previews an invite, never downgrades a member, and stops working when replaced", async () => {
    const { tripId } = await newTrip();
    const editorToken = await invite(tripId, "editor");
    const viewerLink = await api<{ token: string }>("alex", `/api/trips/${tripId}/links`, {
      method: "POST",
      body: { role: "viewer" },
    });
    const preview = await api<{
      title: string;
      role: string;
      myRole: string;
      inviterName: string;
      countries: string[];
    }>("mei", `/api/invites/${viewerLink.body.token}`);
    expect(preview.body).toMatchObject({
      title: "Tokyo & Osaka",
      role: "viewer",
      myRole: "editor",
      inviterName: "Alex Tester",
      countries: ["JP"],
    });
    await api("mei", `/api/invites/${viewerLink.body.token}/accept`, { method: "POST" });
    expect((await state("mei", tripId)).body.myRole).toBe("editor");

    // A new editor link turns the old one off.
    await api("alex", `/api/trips/${tripId}/links`, { method: "POST", body: { role: "editor" } });
    expect((await api("mei", `/api/invites/${editorToken}`)).status).toBe(404);
    const links = await api<{ links: { role: string }[] }>("alex", `/api/trips/${tripId}/links`);
    expect(links.body.links.map((l) => l.role)).toEqual(["editor", "viewer"]);
    await api("alex", `/api/trips/${tripId}/links/viewer`, { method: "DELETE" });
    expect((await api("mei", `/api/invites/${viewerLink.body.token}`)).status).toBe(404);
  });

  it("lets the owner change roles, remove people and hand over the trip", async () => {
    const { tripId } = await newTrip();
    await invite(tripId, "editor");
    const meiId = (await state("alex", tripId)).body.members!.find(
      (m) => m.role === "editor",
    )!.userId;
    await api("alex", `/api/trips/${tripId}/members/${meiId}`, {
      method: "PUT",
      body: { role: "viewer" },
    });
    expect((await state("mei", tripId)).body.myRole).toBe("viewer");

    expect((await api("alex", `/api/trips/${tripId}/leave`, { method: "POST" })).body).toEqual({
      error: "owner-cannot-leave",
    });
    await api("alex", `/api/trips/${tripId}/transfer`, { method: "POST", body: { userId: meiId } });
    expect((await state("mei", tripId)).body.myRole).toBe("owner");
    expect((await state("alex", tripId)).body.myRole).toBe("editor");

    await api("alex", `/api/trips/${tripId}/leave`, { method: "POST" });
    expect((await state("alex", tripId)).status).toBe(404);
  });

  describe("the admin takes somebody off the trip", () => {
    const makeLink = async (tripId: string, role: "editor" | "viewer") =>
      (
        await api<{ token: string }>("alex", `/api/trips/${tripId}/links`, {
          method: "POST",
          body: { role },
        })
      ).body.token;
    const linksOn = async (tripId: string) =>
      (
        await api<{ links: { role: string }[] }>("alex", `/api/trips/${tripId}/links`)
      ).body.links.map((l) => l.role);
    const meiIn = async (tripId: string) =>
      (await state("alex", tripId)).body.members!.find((m) => m.name.startsWith("Mei"))!.userId;

    it("closes the trip to them, and no old link lets them back in", async () => {
      const { tripId } = await newTrip();
      const editLink = await invite(tripId, "editor");
      const viewLink = await makeLink(tripId, "viewer");
      const meiId = await meiIn(tripId);

      const removed = await api("alex", `/api/trips/${tripId}/members/${meiId}`, {
        method: "DELETE",
      });
      expect(removed.body).toEqual({ linksOff: ["editor", "viewer"] });
      expect((await state("alex", tripId)).body.members).toHaveLength(1);
      expect((await state("alex", tripId)).body.viewLinkOn).toBe(false);

      expect((await state("mei", tripId)).status).toBe(404);
      const change = {
        op: "put",
        type: "place",
        id: id(),
        fields: { name: "X", category: "food" },
      };
      expect((await ops("mei", tripId, [change])).status).toBe(404);
      for (const link of [editLink, viewLink]) {
        expect((await api("mei", `/api/invites/${link}`)).status).toBe(404);
        expect((await api("mei", `/api/invites/${link}/accept`, { method: "POST" })).status).toBe(
          404,
        );
      }
      // Nor without signing in.
      expect((await api(null, `/api/view/${viewLink}/state`)).status).toBe(404);

      // Invited again with a new link, they're back.
      await invite(tripId, "viewer");
      expect((await state("mei", tripId)).body.myRole).toBe("viewer");
    });

    it("leaves other trips' links alone, and says so when nobody was removed", async () => {
      const { tripId } = await newTrip();
      const other = await newTrip();
      await makeLink(other.tripId, "editor");
      await invite(tripId, "editor");
      const meiId = await meiIn(tripId);
      const remove = () =>
        api("alex", `/api/trips/${tripId}/members/${meiId}`, { method: "DELETE" });
      expect((await remove()).status).toBe(200);
      expect(await linksOn(other.tripId)).toEqual(["editor"]);

      await makeLink(tripId, "editor");
      expect(await remove()).toMatchObject({ status: 404, body: { error: "member-not-found" } });
      expect(await linksOn(tripId)).toEqual(["editor"]);
    });

    it("is for the admin only, and never the admin themselves", async () => {
      const { tripId } = await newTrip();
      await invite(tripId, "editor");
      const { members } = (await state("mei", tripId)).body;
      const alexId = members!.find((m) => m.role === "owner")!.userId;
      const meiId = await meiIn(tripId);
      const remove = (who: "alex" | "mei", userId: string) =>
        api(who, `/api/trips/${tripId}/members/${userId}`, { method: "DELETE" });
      expect((await remove("mei", alexId)).status).toBe(403);
      expect((await remove("mei", meiId)).status).toBe(403);
      expect((await remove("alex", alexId)).status).toBe(400);
      expect(await linksOn(tripId)).toEqual(["editor"]);
    });

    it("turns only the edit link off when somebody may no longer edit", async () => {
      const { tripId } = await newTrip();
      const editLink = await invite(tripId, "editor");
      await makeLink(tripId, "viewer");
      const meiId = await meiIn(tripId);
      const setRole = (role: string) =>
        api("alex", `/api/trips/${tripId}/members/${meiId}`, { method: "PUT", body: { role } });
      expect((await setRole("viewer")).body).toEqual({ linksOff: ["editor"] });
      expect(await linksOn(tripId)).toEqual(["viewer"]);
      expect((await api("mei", `/api/invites/${editLink}/accept`, { method: "POST" })).status).toBe(
        404,
      );
      expect((await state("mei", tripId)).body.myRole).toBe("viewer");

      // Giving it back, or saying the same again, leaves the links as they are.
      await makeLink(tripId, "editor");
      expect((await setRole("viewer")).body).toEqual({ linksOff: [] });
      expect((await setRole("editor")).body).toEqual({ linksOff: [] });
      expect(await linksOn(tripId)).toEqual(["editor", "viewer"]);
    });

    it("leaves the links on when somebody leaves by themselves", async () => {
      const { tripId } = await newTrip();
      await invite(tripId, "editor");
      await api("mei", `/api/trips/${tripId}/leave`, { method: "POST" });
      expect(await linksOn(tripId)).toEqual(["editor"]);
    });
  });

  it("lets any member copy the trip into their own account", async () => {
    const { tripId } = await newTrip();
    const day = (await state("alex", tripId)).body.rows!.day![0]!.id;
    const placeId = id();
    await ops("alex", tripId, [
      {
        op: "put",
        type: "place",
        id: placeId,
        fields: { name: "Senso-ji", category: "attraction", visited: true },
      },
      {
        op: "put",
        type: "stop",
        id: id(),
        fields: { dayId: day, kind: "place", placeId, position: 1, done: true },
      },
    ]);
    await invite(tripId, "viewer");
    const copy = await api<{ id: string }>("mei", `/api/trips/${tripId}/copy`, { method: "POST" });
    expect(copy.status).toBe(201);
    const rows = (await state("mei", copy.body.id)).body;
    expect(rows.myRole).toBe("owner");
    expect(rows.trip?.title).toBe("Copy of Tokyo & Osaka");
    const place = rows.rows!.place![0]!;
    expect(place).toMatchObject({ name: "Senso-ji", visited: false });
    expect(place.id).not.toBe(placeId);
    expect(rows.rows!.stop![0]).toMatchObject({ placeId: place.id, done: false });
  });

  it("keeps how to travel to each stop, for everyone and in a copy", async () => {
    const { tripId } = await newTrip();
    const day = (await state("alex", tripId)).body.rows!.day![0]!.id;
    const [first, second] = [id(), id()];
    const hotel = { lat: 35.6595, lng: 139.7005 };
    const temple = { lat: 35.7148, lng: 139.7967 };
    const put = (row: string, fields: Record<string, unknown>) =>
      ops("alex", tripId, [{ op: "put", type: "stop", id: row, fields }]);
    await put(first, {
      dayId: day,
      kind: "note",
      position: 1,
      travel: { mode: "walk", from: hotel, to: temple },
    });
    const train = {
      mode: "transit",
      from: temple,
      to: hotel,
      route: "Z>G",
      lines: "Hanzomon Line, Ginza Line",
      minutes: 35,
    };
    expect((await put(second, { dayId: day, kind: "note", position: 2 })).status).toBe(200);
    // Finer positions than a journey needs are rounded, and anything else is left out.
    const sent = { ...train, from: { lat: 35.714812, lng: 139.796689, alt: 3 }, extra: "x" };
    expect((await put(second, { travel: sent })).status).toBe(200);
    await ops("alex", tripId, [{ op: "put", type: "day", id: day, fields: { ride: "drive" } }]);

    await invite(tripId, "viewer");
    const seen = (await state("mei", tripId)).body.rows!;
    expect(seen.stop!.find((s) => s.id === second)!.travel).toEqual(train);
    expect(seen.day!.find((d) => d.id === day)!.ride).toBe("drive");
    const viewer = await ops("mei", tripId, [
      { op: "put", type: "stop", id: second, fields: { travel: null } },
    ]);
    expect(viewer.status).toBe(403);

    const copy = await api<{ id: string }>("mei", `/api/trips/${tripId}/copy`, { method: "POST" });
    const copied = (await state("mei", copy.body.id)).body.rows!.stop!;
    const [one, two] = copied.toSorted((a, b) => a.position - b.position);
    expect(one!.travel).toEqual({ mode: "walk", from: hotel, to: temple });
    expect(two!.travel).toEqual(train);

    expect((await put(second, { travel: null })).status).toBe(200);
    expect(
      (await state("alex", tripId)).body.rows!.stop!.find((s) => s.id === second)!.travel,
    ).toBeNull();
  });

  const here = { lat: 1.3, lng: 103.8 };
  it.each([
    { mode: "teleport", from: here, to: here },
    { mode: "walk" },
    { mode: "walk", from: here },
    { mode: "walk", from: here, to: { lat: 91, lng: 0 } },
    { mode: "walk", from: here, to: { lat: "1.3", lng: 103.8 } },
    { mode: "transit", from: here, to: here, route: "x".repeat(201) },
    { mode: "transit", from: here, to: here, route: "G", lines: "x".repeat(201) },
    { mode: "transit", from: here, to: here, lines: "Ginza Line" },
    { mode: "transit", from: here, to: here, minutes: 0 },
    { mode: "transit", from: here, to: here, minutes: 1441 },
    { mode: "transit", from: here, to: here, minutes: 12.5 },
    ["walk", here, here],
    "walk",
  ])("refuses a way to travel that makes no sense: %j", async (travel) => {
    const { tripId } = await newTrip();
    const day = (await state("alex", tripId)).body.rows!.day![0]!.id;
    const result = await ops("alex", tripId, [
      { op: "put", type: "stop", id: id(), fields: { dayId: day, kind: "note", travel } },
    ]);
    expect(result.status).toBe(400);
  });

  it("takes a route of more than a day, as with a ferry", async () => {
    const { tripId } = await newTrip();
    const day = (await state("alex", tripId)).body.rows!.day![0]!.id;
    const travel = { mode: "transit", from: here, to: here, route: "IC1", minutes: 1500 };
    const result = await ops("alex", tripId, [
      { op: "put", type: "stop", id: id(), fields: { dayId: day, kind: "note", travel } },
    ]);
    expect(result.status).toBe(200);
  });

  it("hides a deleted trip from everyone", async () => {
    const { tripId } = await newTrip();
    await invite(tripId, "editor");
    expect((await api("mei", `/api/trips/${tripId}`, { method: "DELETE" })).status).toBe(403);
    await api("alex", `/api/trips/${tripId}`, { method: "DELETE" });
    expect((await state("mei", tripId)).status).toBe(404);
  });
});

describe("personal preferences", () => {
  it("keeps starred places and walking limit per member", async () => {
    const { tripId } = await newTrip();
    await invite(tripId, "viewer");
    const saved = await api("mei", `/api/trips/${tripId}/prefs`, {
      method: "PUT",
      body: { starred: ["p1", "p1", "bad id!"], walkLimitKm: 9 },
    });
    expect(saved.body).toEqual({ prefs: { starred: ["p1"], walkLimitKm: 5 } });
    expect((await state("alex", tripId)).body.prefs).toEqual({ starred: [], walkLimitKm: 1.2 });
  });

  it("saves the home currency", async () => {
    await api("alex", "/api/me/prefs", { method: "PUT", body: { homeCurrency: "MYR" } });
    expect((await api("alex", "/api/me")).body).toMatchObject({ prefs: { homeCurrency: "MYR" } });
    expect(
      (await api("alex", "/api/me/prefs", { method: "PUT", body: { homeCurrency: "ringgit" } }))
        .status,
    ).toBe(400);
  });
});

describe("photos", () => {
  it("stores a photo, serves it only to members, and deletes it with the trip's change", async () => {
    const { tripId } = await newTrip();
    const bytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]);
    const upload = await api<{ id: string }>(
      "alex",
      `/api/trips/${tripId}/photos?width=10&height=8`,
      {
        method: "POST",
        raw: bytes,
        headers: { "content-type": "image/webp" },
      },
    );
    expect(upload.status).toBe(201);
    const photoId = upload.body.id;

    const read = await api("alex", `/api/photos/${photoId}`);
    expect(read.status).toBe(200);
    expect(read.response.headers.get("content-type")).toBe("image/webp");
    expect(new Uint8Array(await read.response.arrayBuffer())).toEqual(bytes);
    expect((await api("mei", `/api/photos/${photoId}`)).status).toBe(404);

    const notImage = await api("alex", `/api/trips/${tripId}/photos`, {
      method: "POST",
      raw: "<svg/>",
      headers: { "content-type": "image/svg+xml" },
    });
    expect(notImage.status).toBe(415);

    await ops("alex", tripId, [{ op: "del", type: "photo", id: photoId }]);
    expect((await api("alex", `/api/photos/${photoId}`)).status).toBe(404);
    const usage = await api<{ photos: { count: number } }>("alex", "/api/usage");
    expect(usage.body.photos.count).toBe(0);
  });
});
