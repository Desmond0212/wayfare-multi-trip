// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { handleApi } from "@/server/api";
import type { D1Database } from "@/server/db";
import { ensureMigrated, MIGRATIONS } from "@/server/migrations";
import { localD1 } from "@/test/local-d1";

const ORIGIN = "https://wayfare.test";
let db: D1Database;
let dispose: () => Promise<void>;

beforeAll(async () => {
  ({ db, dispose } = await localD1());
});
afterAll(async () => dispose());

const GOOGLE = { GOOGLE_CLIENT_ID: "client-id", GOOGLE_CLIENT_SECRET: "client-secret" };

function call(
  path: string,
  init: RequestInit & { cookie?: string } = {},
  options: { dev?: boolean; env?: object; fetchImpl?: typeof fetch } = {},
) {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", init.cookie);
  const request = new Request(`${ORIGIN}${path}`, { ...init, headers });
  return handleApi(
    request,
    { DB: db, ...options.env },
    {
      dev: options.dev ?? false,
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    },
  );
}

/** "name=value" pairs from Set-Cookie headers, for sending back as a Cookie header. */
function cookiesFrom(response: Response): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of response.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const index = pair!.indexOf("=");
    out[pair!.slice(0, index)] = pair!.slice(index + 1);
  }
  return out;
}

async function signInAs(who: "alex" | "mei"): Promise<string> {
  const response = await call(`/api/auth/dev?as=${who}`, { method: "POST" }, { dev: true });
  expect(response.status).toBe(200);
  return `wf_session=${cookiesFrom(response)["wf_session"]}`;
}

describe("migrations", () => {
  it("applies every migration once, and running again changes nothing", async () => {
    await ensureMigrated(db);
    await ensureMigrated(db);
    const { results } = await db.prepare("SELECT id FROM _migration").all<{ id: string }>();
    expect(results.map((r) => r.id)).toEqual(MIGRATIONS.map((m) => m.id));
  });
});

describe("without a database", () => {
  it("still answers sign-in options, and says the database is missing elsewhere", async () => {
    const env = {};
    const options = await handleApi(new Request(`${ORIGIN}/api/auth/options`), env, { dev: false });
    expect(await options.json()).toEqual({ google: false, dev: false });
    const me = await handleApi(new Request(`${ORIGIN}/api/me`), env, { dev: false });
    expect(me.status).toBe(503);
  });
});

describe("test sign-in (local dev server only)", () => {
  it("does not exist outside the dev server", async () => {
    const response = await call("/api/auth/dev?as=alex", { method: "POST" }, { dev: false });
    expect(response.status).toBe(404);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("signs in, reports the user, and signs out", async () => {
    expect((await call("/api/me")).status).toBe(401);

    const cookie = await signInAs("alex");
    const me = await call("/api/me", { cookie });
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({
      user: { name: "Alex Tester", email: "alex@example.test" },
      prefs: { homeCurrency: "USD" },
    });

    const out = await call("/api/auth/signout", { method: "POST", cookie });
    expect(out.headers.get("set-cookie")).toMatch(/wf_session=; .*Max-Age=0/);
    expect((await call("/api/me", { cookie })).status).toBe(401);
  });

  it("stores only a hash of the session token", async () => {
    const cookie = await signInAs("alex");
    const token = decodeURIComponent(cookie.split("=")[1]!);
    const stored = await db
      .prepare("SELECT COUNT(*) AS n FROM session WHERE token_hash = ?")
      .bind(token)
      .first<{ n: number }>();
    expect(stored?.n).toBe(0);
  });

  it("refuses writes from another site", async () => {
    const response = await call(
      "/api/auth/dev?as=alex",
      { method: "POST", headers: { origin: "https://evil.example" } },
      { dev: true },
    );
    expect(response.status).toBe(403);
  });
});

describe("Google sign-in", () => {
  it("is reported as unavailable until the secrets are set", async () => {
    const response = await call("/api/auth/google");
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/signin?error=google-not-set-up");
  });

  async function start(returnTo: string) {
    const response = await call(
      `/api/auth/google?returnTo=${encodeURIComponent(returnTo)}`,
      {},
      {
        env: GOOGLE,
      },
    );
    expect(response.status).toBe(302);
    const location = new URL(response.headers.get("location")!);
    const pending = cookiesFrom(response)["wf_oauth"]!;
    return { location, cookie: `wf_oauth=${pending}` };
  }

  function fakeGoogle(profile: object) {
    return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") {
        const body = new URLSearchParams(String(init?.body));
        expect(body.get("client_secret")).toBe("client-secret");
        expect(body.get("code_verifier")).toBeTruthy();
        expect(body.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/google/callback`);
        return Response.json({ access_token: "access-token" });
      }
      if (url === "https://openidconnect.googleapis.com/v1/userinfo") {
        expect(new Headers(init?.headers).get("authorization")).toBe("Bearer access-token");
        return Response.json(profile);
      }
      return new Response("unexpected", { status: 500 });
    }) as unknown as typeof fetch;
  }

  it("sends the traveller to Google with state and a PKCE challenge", async () => {
    const { location } = await start("/trips/abc");
    expect(location.origin + location.pathname).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth",
    );
    expect(location.searchParams.get("client_id")).toBe("client-id");
    expect(location.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/google/callback`);
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    expect(location.searchParams.get("state")).toBeTruthy();
    expect(location.searchParams.get("scope")).toBe("openid email profile");
  });

  it("creates the account, signs in and returns to the page the traveller came from", async () => {
    const { location, cookie } = await start("/trips/abc");
    const state = location.searchParams.get("state")!;
    const fetchImpl = fakeGoogle({
      sub: "google-123",
      email: "traveller@example.com",
      email_verified: true,
      name: "Real Traveller",
      picture: "https://lh3.googleusercontent.com/a/photo",
    });
    const response = await call(
      `/api/auth/google/callback?code=the-code&state=${state}`,
      { cookie },
      { env: GOOGLE, fetchImpl },
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/trips/abc");
    const session = cookiesFrom(response)["wf_session"]!;
    expect(session).toBeTruthy();

    const me = await call("/api/me", { cookie: `wf_session=${session}` });
    expect(await me.json()).toMatchObject({
      user: { name: "Real Traveller", email: "traveller@example.com" },
    });

    // Signing in again finds the same account instead of making a second one.
    const again = await start("/");
    await call(
      `/api/auth/google/callback?code=x&state=${again.location.searchParams.get("state")}`,
      { cookie: again.cookie },
      { env: GOOGLE, fetchImpl },
    );
    const count = await db
      .prepare("SELECT COUNT(*) AS n FROM user WHERE google_sub = 'google-123'")
      .first<{ n: number }>();
    expect(count?.n).toBe(1);
  });

  it("rejects a callback whose state doesn't match", async () => {
    const { cookie } = await start("/");
    const fetchImpl = fakeGoogle({ sub: "x" });
    const response = await call(
      "/api/auth/google/callback?code=c&state=forged",
      { cookie },
      { env: GOOGLE, fetchImpl },
    );
    expect(response.headers.get("location")).toBe("/signin?error=state-mismatch");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("never returns to another site after sign-in", async () => {
    const { cookie } = await start("//evil.example/steal");
    const pending = JSON.parse(decodeURIComponent(cookie.slice("wf_oauth=".length)));
    expect(pending.returnTo).toBe("/");
  });

  it("does not keep an unverified email", async () => {
    const { location, cookie } = await start("/");
    const fetchImpl = fakeGoogle({
      sub: "google-unverified",
      email: "someone@example.com",
      email_verified: false,
      name: "Someone",
    });
    const response = await call(
      `/api/auth/google/callback?code=c&state=${location.searchParams.get("state")}`,
      { cookie },
      { env: GOOGLE, fetchImpl },
    );
    const me = await call("/api/me", {
      cookie: `wf_session=${cookiesFrom(response)["wf_session"]}`,
    });
    expect(await me.json()).toMatchObject({ user: { name: "Someone", email: null } });
  });
});

describe("trip list", () => {
  it("needs sign-in", async () => {
    expect((await call("/api/trips")).status).toBe(401);
  });

  it("lists only trips the traveller belongs to, with their role", async () => {
    const alex = await signInAs("alex");
    const mei = await signInAs("mei");
    const ids = await db
      .prepare("SELECT id, google_sub FROM user WHERE google_sub IN ('dev:alex', 'dev:mei')")
      .all<{ id: string; google_sub: string }>();
    const alexId = ids.results.find((r) => r.google_sub === "dev:alex")!.id;
    const meiId = ids.results.find((r) => r.google_sub === "dev:mei")!.id;
    const now = Date.now();
    await db.batch([
      db
        .prepare(
          "INSERT INTO trip (id, title, start_date, end_date, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind("t-tokyo", "Tokyo & Osaka", "2027-03-12", "2027-03-19", meiId, now, now),
      db
        .prepare(
          "INSERT INTO trip (id, title, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
        )
        .bind("t-private", "Mei's secret trip", meiId, now, now),
      db
        .prepare(
          "INSERT INTO trip_destination (id, trip_id, country_code, city, position) VALUES (?, ?, ?, ?, ?)",
        )
        .bind("d1", "t-tokyo", "JP", "Tokyo", 0),
      db
        .prepare(
          "INSERT INTO trip_destination (id, trip_id, country_code, city, position) VALUES (?, ?, ?, ?, ?)",
        )
        .bind("d2", "t-tokyo", "JP", "Osaka", 1),
      db
        .prepare("INSERT INTO trip_member (trip_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)")
        .bind("t-tokyo", meiId, "owner", now),
      db
        .prepare("INSERT INTO trip_member (trip_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)")
        .bind("t-tokyo", alexId, "editor", now),
      db
        .prepare("INSERT INTO trip_member (trip_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)")
        .bind("t-private", meiId, "owner", now),
    ]);

    const alexTrips = (await (await call("/api/trips", { cookie: alex })).json()) as {
      trips: unknown[];
    };
    expect(alexTrips.trips).toEqual([
      {
        id: "t-tokyo",
        title: "Tokyo & Osaka",
        startDate: "2027-03-12",
        endDate: "2027-03-19",
        role: "editor",
        mainAdmin: false,
        memberCount: 2,
        members: [
          { userId: expect.any(String), name: "Mei Tester", avatarUrl: null },
          { userId: expect.any(String), name: "Alex Tester", avatarUrl: null },
        ],
        countries: ["JP"],
        ownerName: "Mei Tester",
      },
    ]);

    const meiTrips = (await (await call("/api/trips", { cookie: mei })).json()) as {
      trips: { id: string; role: string }[];
    };
    expect(meiTrips.trips.map((t) => [t.id, t.role])).toEqual([
      ["t-tokyo", "owner"],
      ["t-private", "owner"],
    ]);
  });
});
