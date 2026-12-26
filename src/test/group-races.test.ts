// @vitest-environment node
/** What happens when two people change the group in the same moment. */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TripStateResponse } from "@/lib/model";
import { handleApi } from "@/server/api";
import type { D1Database, D1Statement } from "@/server/db";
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
function interrupted(question: RegExp, then: () => Promise<unknown>): D1Database {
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
    prepare: (sql) => wrap(db.prepare(sql), sql),
    batch: (statements) => db.batch(statements.map((s) => real.get(s)!)),
  };
}
const ROLE = /SELECT m\.role FROM trip_member m JOIN trip t/;
const INVITE = /FROM invite_link l JOIN trip t/;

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
  const mei = `${trip}/members/${idOf("Mei")}`;
  if (meiRuns) expect((await api("alex", mei, "PUT", { role: "owner" })).status).toBe(200);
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

  it("an admin whose leaving fails halfway is still one, and can try again", async () => {
    const { id, trip } = await group(["mei"]);
    await db
      .prepare(
        `INSERT INTO arrival_card (id, trip_id, user_id, country_code, traveller, created_at)
         SELECT 'card-1', id, created_by, 'JP', 'Alex', 0 FROM trip WHERE id = ?`,
      )
      .bind(id)
      .run();
    const broken: D1Database = {
      ...photosDb,
      prepare: (sql) => {
        if (sql.startsWith("DELETE FROM photo_blob")) throw new Error("the files can't be reached");
        return photosDb.prepare(sql);
      },
      batch: (statements) => photosDb.batch(statements),
    };
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await api("alex", `${trip}/leave`, "POST", undefined, db, broken)).status).toBe(500);
    quiet.mockRestore();
    const { members } = (await api<TripStateResponse>("alex", `${trip}/state`)).body;
    expect(members!.find((m) => m.mainAdmin)?.name).toBe("Alex Tester");
    expect((await api("alex", `${trip}/leave`, "POST")).status).toBe(200);
    expect(await roles(id)).toEqual(["Mei Tester: owner"]);
  });

  it("a trip nobody is left on goes, with its view-only link", async () => {
    const { id, trip } = await group(["mei"]);
    const { token } = (
      await api<{ token: string }>("alex", `${trip}/links`, "POST", { role: "viewer" })
    ).body;
    // Mei deletes the account while Alex, seen a moment ago, is leaving.
    const leave = () => api("alex", `${trip}/leave`, "POST");
    const gone = await api(
      "mei",
      "/api/me",
      "DELETE",
      undefined,
      interrupted(/SELECT trip_id, role FROM trip_member WHERE user_id = \?/, leave),
    );
    expect(gone.status).toBe(200);
    expect(await roles(id)).toEqual([]);
    expect((await api(null, `/api/view/${token}/state`)).status).toBe(404);
    expect(await db.prepare("SELECT 1 FROM trip WHERE id = ?").bind(id).first()).toBeNull();
    await signIn("mei");
  });

  it("two admins who are alone on a trip can't both leave it", async () => {
    const { id, trip } = await group(["mei"]);
    const answers = await Promise.all([
      api("alex", `${trip}/leave`, "POST"),
      api("mei", `${trip}/leave`, "POST"),
    ]);
    expect(answers.map((a) => a.status).sort()).toEqual([200, 400]);
    expect(answers.find((a) => a.status === 400)!.body).toEqual({ error: "last-admin" });
    expect(await roles(id)).toEqual([expect.stringMatching(/: owner$/)]);
  });

  it("joining twice with two taps is joining once", async () => {
    const { id, token } = await group(["mei"], false);
    const join = () => api("sam", `/api/invites/${token}/accept`, "POST");
    expect((await Promise.all([join(), join()])).map((a) => a.status)).toEqual([200, 200]);
    expect(await roles(id)).toHaveLength(3);
  });
});
