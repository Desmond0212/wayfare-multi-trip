import {
  DEV_USERS,
  SignInError,
  devSignIn,
  endSession,
  googleCallback,
  googleStart,
  sessionUser,
  type DevUserKey,
  type GoogleConfig,
  type SessionUser,
} from "@/server/auth";
import type { D1Database } from "@/server/db";
import type { AppEnv } from "@/server/env";
import { ensureMigrated } from "@/server/migrations";

export interface ApiOptions {
  /** True only on the local dev server: enables the test sign-in. */
  dev: boolean;
  fetchImpl?: typeof fetch;
}

class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

function json(status: number, body: unknown, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

function redirect(location: string, setCookies: string[] = []): Response {
  const headers = new Headers({ location, "cache-control": "no-store" });
  for (const value of setCookies) headers.append("set-cookie", value);
  return new Response(null, { status: 302, headers });
}

export function isApiPath(pathname: string): boolean {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function googleConfig(env: AppEnv): GoogleConfig | null {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
  return { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET };
}

/** Writes must come from this site; browsers send Origin on every cross-site POST. */
function assertSameOrigin(request: Request) {
  if (request.method === "GET" || request.method === "HEAD") return;
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new ApiError(403, "cross-site");
}

async function requireUser(db: D1Database, request: Request): Promise<SessionUser> {
  const user = await sessionUser(db, request);
  if (!user) throw new ApiError(401, "signed-out");
  return user;
}

export interface TripSummary {
  id: string;
  title: string;
  startDate: string | null;
  endDate: string | null;
  role: "owner" | "editor" | "viewer";
  memberCount: number;
  countries: string[];
}

async function listTrips(db: D1Database, userId: string): Promise<TripSummary[]> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.title, t.start_date, t.end_date, m.role,
              (SELECT COUNT(*) FROM trip_member x WHERE x.trip_id = t.id) AS member_count,
              (SELECT GROUP_CONCAT(country_code) FROM
                 (SELECT DISTINCT country_code FROM trip_destination d
                  WHERE d.trip_id = t.id ORDER BY position)) AS countries
       FROM trip_member m JOIN trip t ON t.id = m.trip_id
       WHERE m.user_id = ? AND t.deleted_at IS NULL
       ORDER BY COALESCE(t.start_date, '9999') ASC, t.created_at DESC`,
    )
    .bind(userId)
    .all<{
      id: string;
      title: string;
      start_date: string | null;
      end_date: string | null;
      role: TripSummary["role"];
      member_count: number;
      countries: string | null;
    }>();
  return results.map((row) => ({
    id: row.id,
    title: row.title,
    startDate: row.start_date,
    endDate: row.end_date,
    role: row.role,
    memberCount: row.member_count,
    countries: row.countries ? row.countries.split(",") : [],
  }));
}

export async function handleApi(
  request: Request,
  env: AppEnv,
  options: ApiOptions,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;

  try {
    assertSameOrigin(request);

    // Sign-in options are known without a database, so the sign-in page can always load.
    if (path === "/api/auth/options" && method === "GET") {
      return json(200, { google: googleConfig(env) !== null, dev: options.dev });
    }

    const db = env.DB;
    if (!db) return json(503, { error: "database-not-set-up" });
    await ensureMigrated(db);

    if (path === "/api/auth/google" && method === "GET") {
      const google = googleConfig(env);
      if (!google) return redirect("/signin?error=google-not-set-up");
      const { location, setCookie } = await googleStart(request, google);
      return redirect(location, [setCookie]);
    }

    if (path === "/api/auth/google/callback" && method === "GET") {
      const google = googleConfig(env);
      if (!google) return redirect("/signin?error=google-not-set-up");
      try {
        const result = await googleCallback(db, request, google, options.fetchImpl);
        return redirect(result.returnTo, result.setCookies);
      } catch (error) {
        if (error instanceof SignInError) return redirect(`/signin?error=${error.message}`);
        throw error;
      }
    }

    if (path === "/api/auth/dev" && method === "POST") {
      if (!options.dev) throw new ApiError(404, "not-found");
      const who = url.searchParams.get("as") ?? "alex";
      if (!(who in DEV_USERS)) throw new ApiError(400, "unknown-test-user");
      const setCookie = await devSignIn(db, request, who as DevUserKey);
      return json(200, { ok: true }, { "set-cookie": setCookie });
    }

    if (path === "/api/auth/signout" && method === "POST") {
      const setCookie = await endSession(db, request);
      return json(200, { ok: true }, { "set-cookie": setCookie });
    }

    if (path === "/api/me" && method === "GET") {
      const user = await requireUser(db, request);
      const pref = await db
        .prepare("SELECT home_currency FROM user_pref WHERE user_id = ?")
        .bind(user.id)
        .first<{ home_currency: string }>();
      return json(200, { user, prefs: { homeCurrency: pref?.home_currency ?? "USD" } });
    }

    if (path === "/api/trips" && method === "GET") {
      const user = await requireUser(db, request);
      return json(200, { trips: await listTrips(db, user.id) });
    }

    throw new ApiError(404, "not-found");
  } catch (error) {
    if (error instanceof ApiError) return json(error.status, { error: error.code });
    console.error(error);
    return json(500, { error: "server-error" });
  }
}
