// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { handleApi } from "@/server/api";
import { MAX_CARD_BYTES } from "@/server/arrival-cards";
import type { D1Database } from "@/server/db";
import type { ArrivalCard } from "@/lib/model";
import { localD1 } from "@/test/local-d1";

const ORIGIN = "https://wayfare.test";
type Who = "alex" | "mei" | "sam";
let db: D1Database;
let photosDb: D1Database;
let dispose: () => Promise<void>;
const cookies: Record<string, string> = {};

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const PDF = new TextEncoder().encode("%PDF-1.7 a card");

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
  for (const who of ["alex", "mei", "sam"] as const) await signIn(who);
});
afterAll(async () => dispose());

async function api<T = Record<string, unknown>>(
  who: Who | null,
  path: string,
  init: { method?: string; body?: unknown; form?: FormData } = {},
): Promise<{ status: number; body: T; response: Response }> {
  const headers = new Headers();
  if (who) headers.set("cookie", cookies[who]!);
  let body: BodyInit | undefined = init.form;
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
  return {
    status: response.status,
    body: (type.includes("json") ? await response.clone().json() : null) as T,
    response,
  };
}

async function newTrip(who: Who) {
  const destinationId = crypto.randomUUID();
  const { status, body } = await api<{ id: string }>(who, "/api/trips", {
    method: "POST",
    body: {
      title: "Bangkok",
      startDate: "2027-05-01",
      endDate: "2027-05-03",
      destinations: [{ id: destinationId, countryCode: "TH", city: "Bangkok", position: 1 }],
    },
  });
  expect(status).toBe(201);
  return body.id;
}

async function join(owner: Who, joiner: Who, tripId: string) {
  const link = await api<{ token: string }>(owner, `/api/trips/${tripId}/links`, {
    method: "POST",
    body: { role: "viewer" },
  });
  const accept = await api(joiner, `/api/invites/${link.body.token}/accept`, { method: "POST" });
  expect(accept.status).toBe(200);
}

function cardForm(fields: Record<string, string | File> = {}) {
  const form = new FormData();
  const all = { country: "TH", traveller: "Aisyah", reference: "TH123", ...fields };
  for (const [key, value] of Object.entries(all)) form.set(key, value);
  return form;
}
const png = () => new File([PNG], "qr.png", { type: "image/png" });

async function save(who: Who, tripId: string, fields?: Record<string, string | File>) {
  return api<{ card: ArrivalCard; error?: string }>(who, `/api/trips/${tripId}/arrival-cards`, {
    method: "POST",
    form: cardForm(fields),
  });
}
const list = async (who: Who, tripId: string) =>
  (await api<{ cards: ArrivalCard[] }>(who, `/api/trips/${tripId}/arrival-cards`)).body.cards;
const blobs = async (id: string) =>
  (await photosDb
    .prepare("SELECT COUNT(*) AS n FROM photo_blob WHERE id = ?")
    .bind(id)
    .first<{ n: number }>())!.n;

describe("saved arrival cards", () => {
  it("are private until shared, even from the trip's owner", async () => {
    const tripId = await newTrip("alex");
    await join("alex", "mei", tripId);
    // A viewer can keep their own card.
    const saved = await save("mei", tripId, { file: png(), arrivalDate: "2027-05-01" });
    expect(saved.status).toBe(201);
    const card = saved.body.card;
    expect(card).toMatchObject({
      countryCode: "TH",
      traveller: "Aisyah",
      reference: "TH123",
      arrivalDate: "2027-05-01",
      mime: "image/png",
      shared: false,
    });

    expect(await list("mei", tripId)).toHaveLength(1);
    expect(await list("alex", tripId)).toHaveLength(0);
    expect((await api("alex", `/api/arrival-cards/${card.id}`)).status).toBe(404);
    // Not reachable as an ordinary trip photo either.
    expect((await api("alex", `/api/photos/${card.id}`)).status).toBe(404);
    expect((await api("mei", `/api/photos/${card.id}`)).status).toBe(404);

    const mine = await api("mei", `/api/arrival-cards/${card.id}`);
    expect(mine.status).toBe(200);
    expect(mine.response.headers.get("cache-control")).toBe("private, no-store");
    expect(new Uint8Array(await mine.response.arrayBuffer())).toEqual(PNG);

    const put = (who: Who, body: unknown) =>
      api<{ card: ArrivalCard }>(who, `/api/trips/${tripId}/arrival-cards/${card.id}`, {
        method: "PUT",
        body,
      });
    expect((await put("mei", { shared: true })).body.card.shared).toBe(true);
    expect(await list("alex", tripId)).toHaveLength(1);
    expect((await api("alex", `/api/arrival-cards/${card.id}`)).status).toBe(200);
    // Seeing a shared card is not permission to change or delete it.
    expect((await put("alex", { shared: false })).status).toBe(403);
    expect(
      (await api("alex", `/api/trips/${tripId}/arrival-cards/${card.id}`, { method: "DELETE" }))
        .status,
    ).toBe(403);
    // Sharing is with this trip only.
    expect((await api("sam", `/api/arrival-cards/${card.id}`)).status).toBe(404);
    expect((await api(null, `/api/arrival-cards/${card.id}`)).status).toBe(401);

    expect((await put("mei", { shared: false })).status).toBe(200);
    expect((await api("alex", `/api/arrival-cards/${card.id}`)).status).toBe(404);
  });

  it("never appear in the trip's own data", async () => {
    const tripId = await newTrip("alex");
    await save("alex", tripId, { traveller: "SECRET NAME", reference: "REF-9", shared: "1" });
    const state = await api("alex", `/api/trips/${tripId}/state?since=0`);
    expect(JSON.stringify(state.body)).not.toMatch(/SECRET NAME|REF-9/);
    const copy = await api<{ id: string }>("alex", `/api/trips/${tripId}/copy`, { method: "POST" });
    expect(await list("alex", copy.body.id)).toHaveLength(0);
  });

  it("goes by the file's real type and size, and needs a file or a number", async () => {
    const tripId = await newTrip("alex");
    const pdf = await save("alex", tripId, {
      file: new File([PDF], "card.pdf", { type: "application/pdf" }),
      reference: "",
    });
    expect(pdf.body.card).toMatchObject({ mime: "application/pdf", reference: null });

    const html = new File(["<script>alert(1)</script>"], "qr.png", { type: "image/png" });
    expect((await save("alex", tripId, { file: html })).status).toBe(415);
    const big = new File([PNG, new Uint8Array(MAX_CARD_BYTES)], "big.png", { type: "image/png" });
    expect((await save("alex", tripId, { file: big })).status).toBe(413);
    expect((await save("alex", tripId, { reference: "" })).body.error).toBe("empty-card");
    expect((await save("alex", tripId, { traveller: " " })).status).toBe(400);
    expect((await save("alex", tripId, { country: "Thailand" })).status).toBe(400);
    expect((await save("alex", tripId, { arrivalDate: "1 May" })).status).toBe(400);
    expect((await save("sam", tripId)).status).toBe(404);
    expect(await list("alex", tripId)).toHaveLength(1);
  });

  it("can't be reached through another trip", async () => {
    const one = await newTrip("alex");
    const two = await newTrip("alex");
    const { card } = (await save("alex", one)).body;
    const wrong = await api("alex", `/api/trips/${two}/arrival-cards/${card.id}`, {
      method: "DELETE",
    });
    expect(wrong.status).toBe(404);
    expect(await list("alex", one)).toHaveLength(1);
  });

  it("goes when it's deleted, and when its person leaves or is removed", async () => {
    const tripId = await newTrip("alex");
    await join("alex", "mei", tripId);
    await join("alex", "sam", tripId);

    const own = (await save("alex", tripId, { file: png() })).body.card;
    const gone = await api("alex", `/api/trips/${tripId}/arrival-cards/${own.id}`, {
      method: "DELETE",
    });
    expect(gone.status).toBe(200);
    expect(await blobs(own.id)).toBe(0);

    const kept = (await save("alex", tripId, { file: png() })).body.card;
    const meis = (await save("mei", tripId, { file: png(), shared: "1" })).body.card;
    await api("mei", `/api/trips/${tripId}/leave`, { method: "POST" });
    expect((await list("alex", tripId)).map((c) => c.id)).toEqual([kept.id]);
    expect(await blobs(meis.id)).toBe(0);

    const sams = (await save("sam", tripId, { file: png(), shared: "1" })).body.card;
    const samId = (await api<{ user: { id: string } }>("sam", "/api/me")).body.user.id;
    await api("alex", `/api/trips/${tripId}/members/${samId}`, { method: "DELETE" });
    expect(await blobs(sams.id)).toBe(0);
    expect(await blobs(kept.id)).toBe(1);

    await api("alex", `/api/trips/${tripId}`, { method: "DELETE" });
    expect(await blobs(kept.id)).toBe(0);
  });

  it("goes with its person's account, from trips that live on too", async () => {
    const tripId = await newTrip("alex");
    await join("alex", "sam", tripId);
    const card = (await save("sam", tripId, { file: png(), shared: "1" })).body.card;
    expect((await api("sam", "/api/me", { method: "DELETE" })).status).toBe(200);
    expect(await list("alex", tripId)).toHaveLength(0);
    expect(await blobs(card.id)).toBe(0);
  });

  it("keeps the largest file allowed, byte for byte", async () => {
    const tripId = await newTrip("alex");
    const bytes = new Uint8Array(MAX_CARD_BYTES).map((_, i) => (i * 31) % 256);
    bytes.set(PDF);
    const file = new File([bytes], "big.pdf", { type: "application/pdf" });
    const { card } = (await save("alex", tripId, { file })).body;
    expect(card.size).toBe(MAX_CARD_BYTES);
    const back = await api("alex", `/api/arrival-cards/${card.id}`);
    const same = Buffer.compare(Buffer.from(await back.response.arrayBuffer()), Buffer.from(bytes));
    expect(same).toBe(0);
  });

  it("aren't saved when the person was removed while the file uploaded", async () => {
    const tripId = await newTrip("alex");
    await join("alex", "mei", tripId);
    const meiId = (await api<{ user: { id: string } }>("mei", "/api/me")).body.user.id;
    // The membership check passes, then Alex removes her before the body has arrived.
    const encoded = new Response(cardForm({ file: png(), shared: "1" }));
    const type = encoded.headers.get("content-type")!;
    const body = new Uint8Array(await encoded.arrayBuffer());
    const slow = new ReadableStream<Uint8Array>(
      {
        async pull(controller) {
          await api("alex", `/api/trips/${tripId}/members/${meiId}`, { method: "DELETE" });
          controller.enqueue(body);
          controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    const before = await photosDb.prepare("SELECT COUNT(*) AS n FROM photo_blob").first();
    const response = await handleApi(
      new Request(`${ORIGIN}/api/trips/${tripId}/arrival-cards`, {
        method: "POST",
        headers: { cookie: cookies["mei"]!, "content-type": type },
        body: slow,
        duplex: "half",
      } as RequestInit),
      { DB: db, PHOTOS_DB: photosDb },
      { dev: true },
    );
    expect(response.status).toBe(404);
    expect(await list("alex", tripId)).toHaveLength(0);
    expect(await photosDb.prepare("SELECT COUNT(*) AS n FROM photo_blob").first()).toEqual(before);
  });

  it("hides the card of somebody who left, and deletes a file it couldn't the next time", async () => {
    const tripId = await newTrip("alex");
    await join("alex", "mei", tripId);
    const { card } = (await save("mei", tripId, { file: png(), shared: "1" })).body;
    const broken = new Proxy(photosDb, {
      get(target, key) {
        if (key === "prepare")
          return (sql: string) => {
            if (sql.startsWith("DELETE")) throw new Error("photos database is down");
            return target.prepare(sql);
          };
        const value = Reflect.get(target, key) as unknown;
        return typeof value === "function" ? (value as () => unknown).bind(target) : value;
      },
    });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const left = await handleApi(
      new Request(`${ORIGIN}/api/trips/${tripId}/leave`, {
        method: "POST",
        headers: { cookie: cookies["mei"]! },
      }),
      { DB: db, PHOTOS_DB: broken },
      { dev: true },
    );
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
    expect(left.status).toBe(200);
    expect(await list("alex", tripId)).toHaveLength(0);
    expect(await blobs(card.id)).toBe(1);
    // Anybody saving a card anywhere is the next time.
    await save("alex", await newTrip("alex"), { file: png() });
    expect(await blobs(card.id)).toBe(0);
  });
});
