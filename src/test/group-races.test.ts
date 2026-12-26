// @vitest-environment node
/** What happens when two people change the group in the same moment. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TripStateResponse } from "@/lib/model";
import { handleApi } from "@/server/api";
import type { D1Database, D1Statement } from "@/server/db";
import { PHOTO_MIGRATIONS, ensureMigrated } from "@/server/migrations";
import { localD1 } from "@/test/local-d1";

const ORIGIN = "https://wayfare.test";
type Who = "alex" | "mei" | "sam";
let db: D1Database;
let photosDb: D1Database;
let dispose: () => Promise<void>;
const cookies: Record<string, string> = {};

async function signIn(who: Who) {
  const request = new Request(`${ORIGIN}/api/auth/dev?as=${who}`, { method: "POST" });
  const response = await handleApi(request, { DB: db }, { dev: true });
  cookies[who] = response.headers.get("set-cookie")!.split(";")[0]!;
}

beforeAll(async () => {
  ({ db, photosDb, dispose } = await localD1());
  await ensureMigrated(photosDb, PHOTO_MIGRATIONS);
  for (const who of ["alex", "mei", "sam"] as const) await signIn(who);
});
afterAll(async () => dispose());

async function api<T = Record<string, unknown>>(
  who: Who | null,
  path: string,
  method = "GET",
  body?: unknown,
  database = db,
  files = photosDb,
) {
  const response = await handleApi(
    new Request(`${ORIGIN}${path}`, {
      method,
      headers: { "content-type": "application/json", ...(who ? { cookie: cookies[who]! } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
    { DB: database, PHOTOS_DB: files },
    { dev: true },
  );
  return { status: response.status, body: (await response.json()) as T };
}

/** The database, but `then` happens right after the first question that matches. */
function interrupted(question: RegExp, then: () => Promise<unknown>, database = db): D1Database {
  let done = false;
  const real = new WeakMap<D1Statement, D1Statement>();
  const wrap = (statement: D1Statement, sql: string): D1Statement => {
    const after = async <T>(answer: Promise<T>) => {
      const value = await answer;
      if (!done && question.test(sql)) {
        done = true;
        await then();
      }
      return value;
    };
    const wrapped: D1Statement = {
      bind: (...values) => wrap(statement.bind(...values), sql),
      first: <T>() => after(statement.first<T>()),
      all: <T>() => after(statement.all<T>()),
      run: () => after(statement.run()),
    };
    real.set(wrapped, statement);
    return wrapped;
  };
  return {
    prepare: (sql) => wrap(database.prepare(sql), sql),
    batch: (statements) => database.batch(statements.map((s) => real.get(s)!)),
  };
}
const ROLE = /SELECT m\.role FROM trip_member m JOIN trip t/;
const INVITE = /FROM invite_link l JOIN trip t/;
const MAIN = /AS id FROM trip t WHERE t\.id = \?/;
const MAIN_OR_LINKS = /SELECT DISTINCT role FROM invite_link/;
const VIEWER = { role: "viewer" };

/** The file database, while nothing can be deleted from it. */
const withoutFiles = (): D1Database => ({
  prepare: (sql) => {
    if (sql.startsWith("DELETE FROM photo_blob")) throw new Error("the files can't be reached");
    return photosDb.prepare(sql);
  },
  batch: (statements) => photosDb.batch(statements),
});

/** The file database, while it doesn't answer at all, on a server that hasn't used it yet. */
const filesDown = (): D1Database => {
  const down = () => {
    throw new Error("the files can't be reached");
  };
  return { prepare: down, batch: down };
};

/** An arrival card that `name` shares with the trip, with its file. */
async function saveCard(tripId: string, name: string): Promise<string> {
  const card = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO arrival_card (id, trip_id, user_id, country_code, traveller, mime, shared, created_at)
       SELECT ?, m.trip_id, m.user_id, 'JP', u.name, 'image/png', 1, 0
       FROM trip_member m JOIN user u ON u.id = m.user_id
       WHERE m.trip_id = ? AND u.name LIKE ?`,
    )
    .bind(card, tripId, `${name}%`)
    .run();
  await photosDb
    .prepare("INSERT INTO photo_blob (id, trip_id, mime, bytes, created_at) VALUES (?, ?, ?, ?, 0)")
    .bind(card, tripId, "image/png", "AAAA")
    .run();
  return card;
}

/** What is left of an arrival card: whether the trip sees it, and whether its file is there. */
async function kept(card: string) {
  const row = await db
    .prepare("SELECT shared FROM arrival_card WHERE id = ?")
    .bind(card)
    .first<{ shared: number }>();
  const file = await photosDb.prepare("SELECT 1 FROM photo_blob WHERE id = ?").bind(card).first();
  return { shared: row?.shared ?? null, file: file !== null };
}
const SHARED = { shared: 1, file: true };
const GONE = { shared: null, file: false };

/** Alex made the trip; `editors` joined with the edit link. Mei is an admin when `meiRuns`. */
async function group(editors: Who[], meiRuns = true) {
  const { id } = (
    await api<{ id: string }>("alex", "/api/trips", "POST", {
      title: "Tokyo",
      destinations: [{ id: crypto.randomUUID(), countryCode: "JP", city: "Tokyo", position: 1 }],
    })
  ).body;
  const trip = `/api/trips/${id}`;
  const { token } = (await api<{ token: string }>("alex", `${trip}/links`, "POST", EDITOR)).body;
  for (const who of editors) await api(who, `/api/invites/${token}/accept`, "POST");
  const { members } = (await api<TripStateResponse>("alex", `${trip}/state`)).body;
  const idOf = (name: string) => members!.find((m) => m.name.startsWith(name))!.userId;
  const mei = editors.includes("mei") ? `${trip}/members/${idOf("Mei")}` : "";
  if (mei && meiRuns) expect((await api("alex", mei, "PUT", { role: "owner" })).status).toBe(200);
  return { id, trip, token, mei };
}
const EDITOR = { role: "editor" };

const roles = async (tripId: string) =>
  (
    await db
      .prepare(
        `SELECT u.name || ': ' || m.role AS line FROM trip_member m JOIN user u ON u.id = m.user_id
         WHERE m.trip_id = ? ORDER BY u.name`,
      )
      .bind(tripId)
      .all<{ line: string }>()
  ).results.map((r) => r.line);

describe("in the same moment", () => {
  it("a dismissed admin can't make themself one again", async () => {
    const { id, mei } = await group(["mei"]);
    const dismiss = () => api("alex", mei, "PUT", EDITOR);
    const own = await api("mei", mei, "PUT", { role: "owner" }, interrupted(ROLE, dismiss));
    expect(own).toEqual({ status: 403, body: { error: "main-admin-only" } });
    expect(await roles(id)).toEqual(["Alex Tester: owner", "Mei Tester: editor"]);
  });

  it("a removed admin gets no new link, and the group's own link isn't touched", async () => {
    const { id, trip, mei } = await group(["mei"]);
    let fresh = "";
    const link = await api(
      "mei",
      `${trip}/links`,
      "POST",
      EDITOR,
      interrupted(ROLE, async () => {
        await api("alex", mei, "DELETE");
        fresh = (await api<{ token: string }>("alex", `${trip}/links`, "POST", EDITOR)).body.token;
      }),
    );
    expect(link).toEqual({ status: 404, body: { error: "trip-not-found" } });
    expect((await api("sam", `/api/invites/${fresh}`)).status).toBe(200);
    expect(await roles(id)).toEqual(["Alex Tester: owner"]);
  });

  it("somebody who was removed can't come back with the link they came with", async () => {
    const { id, token, mei } = await group(["mei"], false);
    const remove = () => api("alex", mei, "DELETE");
    const back = await api(
      "mei",
      `/api/invites/${token}/accept`,
      "POST",
      undefined,
      interrupted(INVITE, remove),
    );
    expect(back).toEqual({ status: 404, body: { error: "invite-not-found" } });
    expect(await roles(id)).toEqual(["Alex Tester: owner"]);
  });

  it("somebody who may only view from now on can't edit again with that link", async () => {
    const { id, token, mei } = await group(["mei"], false);
    await api("alex", mei, "PUT", { role: "viewer" });
    const again = (await api<{ token: string }>("alex", `/api/trips/${id}/links`, "POST", EDITOR))
      .body.token;
    expect(again).not.toBe(token);
    const off = () => api("alex", `/api/trips/${id}/links/editor`, "DELETE");
    const back = await api(
      "mei",
      `/api/invites/${again}/accept`,
      "POST",
      undefined,
      interrupted(INVITE, off),
    );
    expect(back.body).toMatchObject({ role: "viewer" });
    expect(await roles(id)).toEqual(["Alex Tester: owner", "Mei Tester: viewer"]);
  });

  it("somebody put down to viewing isn't lifted up again by stepping down", async () => {
    const { id, mei } = await group(["mei"]);
    const lower = () => api("alex", mei, "PUT", { role: "viewer" });
    await api("mei", mei, "PUT", EDITOR, interrupted(ROLE, lower));
    expect(await roles(id)).toEqual(["Alex Tester: owner", "Mei Tester: viewer"]);
  });

  it("two admins who are alone on a trip can't both leave it", async () => {
    const { id, trip } = await group(["mei"]);
    const cards = [await saveCard(id, "Alex"), await saveCard(id, "Mei")];
    const answers = await Promise.all([
      api("alex", `${trip}/leave`, "POST"),
      api("mei", `${trip}/leave`, "POST"),
    ]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 400]);
    expect(answers.find((a) => a.status === 400)!.body).toEqual({ error: "last-admin" });
    expect(await roles(id)).toEqual([expect.stringMatching(/: owner$/)]);
    // Whoever has to stay still has their arrival card, as they shared it.
    const alexWent = answers[0]!.status === 200;
    expect(await kept(cards[0]!)).toEqual(alexWent ? GONE : SHARED);
    expect(await kept(cards[1]!)).toEqual(alexWent ? SHARED : GONE);
  });

  it("leaving while the trip is being deleted is simply done", async () => {
    const { trip } = await group(["mei"]);
    const close = () => api("alex", trip, "DELETE");
    const left = await api("mei", `${trip}/leave`, "POST", undefined, interrupted(ROLE, close));
    expect(left.status).toBe(200);
  });

  it("somebody who was just made an admin isn't removed by an admin who may not do that", async () => {
    const { id, trip, token, mei } = await group(["mei", "sam"]);
    const card = await saveCard(id, "Sam");
    const { members } = (await api<TripStateResponse>("alex", `${trip}/state`)).body;
    const sam = `${trip}/members/${members!.find((m) => m.name.startsWith("Sam"))!.userId}`;
    const promote = () => api("alex", sam, "PUT", { role: "owner" });
    const refused = await api("mei", sam, "DELETE", undefined, interrupted(MAIN, promote));
    expect(refused).toEqual({ status: 403, body: { error: "main-admin-only" } });
    expect(await roles(id)).toHaveLength(3);
    expect(await kept(card)).toEqual(SHARED);
    expect((await api(null, `/api/invites/${token}`)).status).toBe(200);
    // The main admin still can.
    expect((await api("alex", mei, "DELETE")).status).toBe(200);
  });

  it("an admin who has just been removed changes nobody anymore", async () => {
    for (const [method, body] of [["DELETE", undefined] as const, ["PUT", VIEWER] as const]) {
      const { id, trip, mei } = await group(["mei", "sam"]);
      const { members } = (await api<TripStateResponse>("alex", `${trip}/state`)).body;
      const sam = `${trip}/members/${members!.find((m) => m.name.startsWith("Sam"))!.userId}`;
      let fresh = "";
      const remove = async () => {
        await api("alex", mei, "DELETE");
        fresh = (await api<{ token: string }>("alex", `${trip}/links`, "POST", EDITOR)).body.token;
      };
      const refused = await api("mei", sam, method, body, interrupted(MAIN_OR_LINKS, remove));
      expect(refused).toEqual({ status: 404, body: { error: "trip-not-found" } });
      expect(await roles(id)).toEqual(["Alex Tester: owner", "Sam Tester: editor"]);
      expect((await api(null, `/api/invites/${fresh}`)).status).toBe(200);
    }
  });

  it("the last admin isn't removed by somebody who has just left", async () => {
    const { id, trip, token, mei } = await group(["mei"]);
    const card = await saveCard(id, "Mei");
    const leave = () => api("alex", `${trip}/leave`, "POST");
    const refused = await api("alex", mei, "DELETE", undefined, interrupted(MAIN, leave));
    expect(refused).toEqual({ status: 404, body: { error: "trip-not-found" } });
    expect(await roles(id)).toEqual(["Mei Tester: owner"]);
    expect(await kept(card)).toEqual(SHARED);
    expect((await api(null, `/api/invites/${token}`)).status).toBe(200);
  });
});

describe("when the files can't be reached", () => {
  const quiet = () => vi.spyOn(console, "error").mockImplementation(() => {});

  it("leaving works, nobody sees the arrival card, and its file goes the next time", async () => {
    const { id, trip } = await group(["mei", "sam"], false);
    const card = await saveCard(id, "Mei");
    const file = async () => {
      const cookie = cookies["alex"]!;
      const request = new Request(`${ORIGIN}/api/arrival-cards/${card}`, { headers: { cookie } });
      return (await handleApi(request, { DB: db, PHOTOS_DB: photosDb }, { dev: true })).status;
    };
    expect(await file()).toBe(200);
    const logged = quiet();
    const left = await api("mei", `${trip}/leave`, "POST", undefined, db, withoutFiles());
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
    expect(left.status).toBe(200);
    expect(await kept(card)).toEqual({ shared: 0, file: true });
    expect((await api("alex", `${trip}/arrival-cards`)).body).toEqual({ cards: [] });
    expect(await file()).toBe(404);
    expect((await api("sam", `${trip}/leave`, "POST")).status).toBe(200);
    expect(await kept(card)).toEqual(GONE);
  });

  it("a card that is being changed while its owner leaves isn't shared again", async () => {
    const { id, trip } = await group(["mei"], false);
    const card = await saveCard(id, "Mei");
    const logged = quiet();
    const leave = () => api("mei", `${trip}/leave`, "POST", undefined, db, withoutFiles());
    const change = await api(
      "mei",
      `${trip}/arrival-cards/${card}`,
      "PUT",
      { shared: true },
      interrupted(ROLE, leave),
    );
    logged.mockRestore();
    expect(change).toEqual({ status: 404, body: { error: "card-not-found" } });
    expect(await kept(card)).toEqual({ shared: 0, file: true });
  });

  it("people can leave and be removed, card or not, on a server that has just started", async () => {
    const { id, trip, mei } = await group(["mei", "sam"], false);
    const card = await saveCard(id, "Sam");
    const logged = quiet();
    const answers = [
      await api("alex", mei, "DELETE", undefined, db, filesDown()),
      await api("sam", `${trip}/leave`, "POST", undefined, db, filesDown()),
    ];
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
    expect(answers.map((a) => a.status)).toEqual([200, 200]);
    expect(await roles(id)).toEqual(["Alex Tester: owner"]);
    expect(await kept(card)).toEqual({ shared: 0, file: true });
  });

  it("an account isn't deleted by halves", async () => {
    const { id } = await group(["mei"], false);
    const card = await saveCard(id, "Mei");
    const logged = quiet();
    const first = await api("mei", "/api/me", "DELETE", undefined, db, withoutFiles());
    logged.mockRestore();
    expect(first.status).toBe(500);
    expect(await kept(card)).toEqual(SHARED);
    expect(await roles(id)).toEqual(["Alex Tester: owner", "Mei Tester: editor"]);
    expect((await api("mei", "/api/me", "DELETE")).status).toBe(200);
    expect(await kept(card)).toEqual(GONE);
    await signIn("mei");
  });
});

/** Mei deletes the account; `then` happens after the server looked up which trips Mei is on. */
const deleteMei = async (then: () => Promise<unknown>, files = photosDb) => {
  const gone = await api(
    "mei",
    "/api/me",
    "DELETE",
    undefined,
    interrupted(MEMBER_OF, then),
    files,
  );
  await signIn("mei");
  return gone.status;
};
const MEMBER_OF = /SELECT trip_id FROM trip_member WHERE user_id = \?$/;

describe("when the last two people go in the same moment", () => {
  const viewLink = async (trip: string) => {
    const link = await api<{ token: string }>("alex", `${trip}/links`, "POST", { role: "viewer" });
    return `/api/view/${link.body.token}/state`;
  };

  it("the trip goes, with its view-only link", async () => {
    const { id, trip } = await group(["mei"]);
    const link = await viewLink(trip);
    expect(await deleteMei(() => api("alex", `${trip}/leave`, "POST"))).toBe(200);
    expect(await roles(id)).toEqual([]);
    expect((await api(null, link)).status).toBe(404);
    expect(await db.prepare("SELECT 1 FROM trip WHERE id = ?").bind(id).first()).toBeNull();
  });

  it("the account and the view-only link go even when the trip's photos can't be reached", async () => {
    const { id, trip } = await group(["mei"]);
    const link = await viewLink(trip);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const status = await deleteMei(() => api("alex", `${trip}/leave`, "POST"), withoutFiles());
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
    expect(status).toBe(200);
    expect(await roles(id)).toEqual([]);
    expect((await api(null, link)).status).toBe(404);
  });

  it("nobody can join the trip before it goes", async () => {
    const { id, trip, token } = await group(["mei"]);
    let joined = 0;
    const join = async () => {
      joined = (await api("sam", `/api/invites/${token}/accept`, "POST")).status;
    };
    // Alex leaves first; Sam taps Join between the account going and the trip going.
    const leaveFirst = interrupted(MEMBER_OF, () => api("alex", `${trip}/leave`, "POST"));
    const thenJoin = interrupted(/json_each/, join, leaveFirst);
    expect((await api("mei", "/api/me", "DELETE", undefined, thenJoin)).status).toBe(200);
    await signIn("mei");
    expect(joined).toBe(404);
    expect(await roles(id)).toEqual([]);
  });

  it("nobody joins a trip whose only member is deleting their account", async () => {
    // A fresh account, so that this trip is the only one it has.
    await api("alex", "/api/me", "DELETE");
    await signIn("alex");
    const { id, token } = await group([]);
    let joined = 0;
    const join = async () => {
      joined = (await api("sam", `/api/invites/${token}/accept`, "POST")).status;
    };
    const asked = interrupted(/SELECT 1 FROM trip_member m JOIN trip t/, join);
    expect((await api("alex", "/api/me", "DELETE", undefined, asked)).status).toBe(200);
    await signIn("alex");
    expect(joined).toBe(404);
    expect(await db.prepare("SELECT 1 FROM trip WHERE id = ?").bind(id).first()).toBeNull();
  });

  it("somebody who can only view becomes the admin when they stay", async () => {
    const { id, trip } = await group(["mei", "sam"], false);
    const { members } = (await api<TripStateResponse>("alex", `${trip}/state`)).body;
    const sam = members!.find((m) => m.name.startsWith("Sam"))!.userId;
    await api("alex", `${trip}/members/${sam}`, "PUT", { role: "viewer" });
    // Alex goes first, which makes Mei the admin while Mei's account is being deleted.
    expect(await deleteMei(() => api("alex", "/api/me", "DELETE"))).toBe(200);
    await signIn("alex");
    expect(await roles(id)).toEqual(["Sam Tester: owner"]);
  });
});

describe("an account that couldn't be deleted", () => {
  it("keeps its trip, with the links people already have", async () => {
    await api("alex", "/api/me", "DELETE");
    await signIn("alex");
    const { id, trip, token } = await group([]);
    const old = (await api<{ token: string }>("alex", `${trip}/links`, "POST", VIEWER)).body.token;
    await api("alex", `${trip}/links/viewer`, "DELETE");
    const view = (await api<{ token: string }>("alex", `${trip}/links`, "POST", VIEWER)).body.token;
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = await api("alex", "/api/me", "DELETE", undefined, db, withoutFiles());
    logged.mockRestore();
    expect(failed.status).toBe(500);
    expect(await roles(id)).toEqual(["Alex Tester: owner"]);
    expect((await api(null, `/api/view/${view}/state`)).status).toBe(200);
    expect((await api(null, `/api/invites/${token}`)).status).toBe(200);
    // One that was turned off before stays off.
    expect((await api(null, `/api/view/${old}/state`)).status).toBe(404);
    expect((await api("alex", "/api/me", "DELETE")).status).toBe(200);
    await signIn("alex");
    expect((await api(null, `/api/view/${view}/state`)).status).toBe(404);
  });
});

describe("a card that is saved in the same moment", () => {
  const files = async (tripId: string) =>
    (
      await photosDb
        .prepare("SELECT id FROM photo_blob WHERE trip_id = ?")
        .bind(tripId)
        .all<{ id: string }>()
    ).results;

  it("goes with the account, file and all", async () => {
    const { id } = await group(["mei"], false);
    const cardsAsked = interrupted(/SELECT id FROM arrival_card WHERE user_id/, () =>
      saveCard(id, "Mei"),
    );
    expect((await api("mei", "/api/me", "DELETE", undefined, cardsAsked)).status).toBe(200);
    await signIn("mei");
    expect(await files(id)).toEqual([]);
  });

  it("goes with the trip, file and all", async () => {
    const { id, trip } = await group(["mei"], false);
    const filesGone = interrupted(
      /DELETE FROM photo_blob WHERE trip_id/,
      () => saveCard(id, "Mei"),
      photosDb,
    );
    expect((await api("alex", trip, "DELETE", undefined, db, filesGone)).status).toBe(200);
    expect(await files(id)).toEqual([]);
  });
});

describe("two taps", () => {
  it("joining twice with two taps is joining once", async () => {
    const { id, token } = await group(["mei"], false);
    const join = () => api("sam", `/api/invites/${token}/accept`, "POST");
    expect((await Promise.all([join(), join()])).map((a) => a.status)).toEqual([200, 200]);
    expect(await roles(id)).toHaveLength(3);
  });
});
