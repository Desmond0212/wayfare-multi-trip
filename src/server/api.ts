import {
  createCard,
  deleteCard,
  listCards,
  readCardFile,
  updateCard,
} from "@/server/arrival-cards";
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
import { GeoError, lookupPlace, resolveInput, searchPlaces, type GeoContext } from "@/server/geo";
import { ensureMigrated, PHOTO_MIGRATIONS } from "@/server/migrations";
import {
  TripError,
  acceptInvite,
  applyOps,
  copyTrip,
  createLink,
  createTrip,
  deleteAccount,
  deleteTrip,
  isDailyLimit,
  leaveTrip,
  listLinks,
  photoUsage,
  previewInvite,
  readPhoto,
  removeMember,
  revokeLink,
  saveMyPrefs,
  setMemberRole,
  transferOwnership,
  tripState,
  uploadPhoto,
} from "@/server/trips";
import { previewSignedOut, viewLinkPhoto, viewLinkState } from "@/server/view-link";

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

/** The photos database when it's bound; deleting still works without it. */
async function optionalPhotosDatabase(env: AppEnv): Promise<D1Database | undefined> {
  if (!env.PHOTOS_DB) return undefined;
  await ensureMigrated(env.PHOTOS_DB, PHOTO_MIGRATIONS);
  return env.PHOTOS_DB;
}

async function photosDatabase(env: AppEnv): Promise<D1Database> {
  if (!env.PHOTOS_DB) throw new ApiError(503, "photos-not-set-up");
  await ensureMigrated(env.PHOTOS_DB, PHOTO_MIGRATIONS);
  return env.PHOTOS_DB;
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
  /** The first few people on it, in the order they joined, for the pictures on the trip's card. */
  members: { userId: string; name: string; avatarUrl: string | null }[];
  countries: string[];
  ownerName: string | null;
}

const CARD_FACES = 5;

const MAX_BODY_BYTES = 1_500_000;

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) throw new ApiError(413, "too-large");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new ApiError(413, "too-large");
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError(400, "bad-json");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new ApiError(400, "bad-body");
  return body as Record<string, unknown>;
}

async function listTrips(db: D1Database, userId: string): Promise<TripSummary[]> {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.title, t.start_date, t.end_date, m.role,
              (SELECT COUNT(*) FROM trip_member x WHERE x.trip_id = t.id) AS member_count,
              (SELECT u.name FROM trip_member o JOIN user u ON u.id = o.user_id
                 WHERE o.trip_id = t.id AND o.role = 'owner') AS owner_name,
              (SELECT GROUP_CONCAT(country_code) FROM
                 (SELECT DISTINCT country_code FROM trip_destination d
                  WHERE d.trip_id = t.id AND d.deleted = 0 ORDER BY position)) AS countries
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
      owner_name: string | null;
      countries: string | null;
    }>();
  const people = await db
    .prepare(
      `SELECT m.trip_id, m.user_id, u.name, u.avatar_url
       FROM trip_member mine
       JOIN trip_member m ON m.trip_id = mine.trip_id
       JOIN user u ON u.id = m.user_id
       WHERE mine.user_id = ? ORDER BY m.joined_at, m.rowid`,
    )
    .bind(userId)
    .all<{ trip_id: string; user_id: string; name: string; avatar_url: string | null }>();
  const faces = new Map<string, TripSummary["members"]>();
  for (const p of people.results) {
    const list = faces.get(p.trip_id) ?? [];
    if (list.length < CARD_FACES)
      list.push({ userId: p.user_id, name: p.name, avatarUrl: p.avatar_url });
    faces.set(p.trip_id, list);
  }
  return results.map((row) => ({
    id: row.id,
    title: row.title,
    startDate: row.start_date,
    endDate: row.end_date,
    role: row.role,
    memberCount: row.member_count,
    members: faces.get(row.id) ?? [],
    countries: row.countries ? row.countries.split(",") : [],
    ownerName: row.owner_name,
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

    if (path === "/api/me" && method === "DELETE") {
      const user = await requireUser(db, request);
      await deleteAccount(db, await optionalPhotosDatabase(env), user.id);
      const setCookie = await endSession(db, request);
      return json(200, { ok: true }, { "set-cookie": setCookie });
    }

    if (path === "/api/me/prefs" && method === "PUT") {
      const user = await requireUser(db, request);
      const body = await readJson(request);
      const currency = body["homeCurrency"];
      if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
        throw new ApiError(400, "bad-currency");
      }
      await db
        .prepare(
          `INSERT INTO user_pref (user_id, home_currency) VALUES (?, ?)
           ON CONFLICT (user_id) DO UPDATE SET home_currency = excluded.home_currency`,
        )
        .bind(user.id, currency)
        .run();
      return json(200, { prefs: { homeCurrency: currency } });
    }

    if (path === "/api/trips" && method === "GET") {
      const user = await requireUser(db, request);
      return json(200, { trips: await listTrips(db, user.id) });
    }

    if (path === "/api/trips" && method === "POST") {
      const user = await requireUser(db, request);
      return json(201, await createTrip(db, user.id, await readJson(request)));
    }

    // ---- place lookup (signed-in only, so the free services aren't open to everyone) ----
    const geo: GeoContext = {
      origin: url.origin,
      geoapifyKey: env.GEOAPIFY_API_KEY?.trim() || null,
      cache: db,
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    };
    if (path === "/api/geo/search" && method === "GET") {
      await requireUser(db, request);
      const lat = Number(url.searchParams.get("lat"));
      const lng = Number(url.searchParams.get("lng"));
      const near =
        url.searchParams.has("lat") && Number.isFinite(lat) && Number.isFinite(lng)
          ? { lat, lng }
          : null;
      const found = await searchPlaces(
        {
          q: url.searchParams.get("q") ?? "",
          countryCodes: (url.searchParams.get("countries") ?? "").split(",").filter(Boolean),
          near,
          kind: url.searchParams.get("kind") === "city" ? "city" : "place",
        },
        geo,
      );
      return json(200, found);
    }
    if (path === "/api/geo/resolve" && method === "POST") {
      await requireUser(db, request);
      return json(200, await resolveInput(await readJson(request), geo));
    }
    if (path === "/api/geo/lookup" && method === "GET") {
      await requireUser(db, request);
      return json(
        200,
        await lookupPlace(url.searchParams.get("ref") ?? "", geo, url.searchParams.get("wikidata")),
      );
    }

    // ---- invites ----
    const invite = /^\/api\/invites\/([A-Za-z0-9_-]+)(\/accept)?$/.exec(path);
    if (invite) {
      const token = invite[1]!;
      if (!invite[2] && method === "GET") {
        const user = await sessionUser(db, request);
        return json(
          200,
          user ? await previewInvite(db, token, user.id) : await previewSignedOut(db, token),
        );
      }
      const user = await requireUser(db, request);
      if (invite[2] && method === "POST") return json(200, await acceptInvite(db, token, user.id));
    }

    // ---- a trip seen with its view-only link: no account, and only ever GET ----
    const view = /^\/api\/view\/([A-Za-z0-9_-]+)\/(?:state|photos\/([A-Za-z0-9_-]+))$/.exec(path);
    if (view && method === "GET") {
      const [, token, photoId] = view as unknown as [string, string, string?];
      if (!photoId) {
        const since = Number(url.searchParams.get("since") ?? "0");
        return json(200, await viewLinkState(db, token, Number.isFinite(since) ? since : 0));
      }
      const { mime, bytes } = await viewLinkPhoto(db, await photosDatabase(env), token, photoId);
      return new Response(bytes, {
        headers: {
          "content-type": mime,
          // A day, not for ever: the link can be turned off.
          "cache-control": "private, max-age=86400",
          "x-content-type-options": "nosniff",
        },
      });
    }

    // ---- photos ----
    const photo = /^\/api\/photos\/([A-Za-z0-9_-]+)$/.exec(path);
    if (photo && method === "GET") {
      const user = await requireUser(db, request);
      const photosDb = await photosDatabase(env);
      const { mime, bytes } = await readPhoto(db, photosDb, photo[1]!, user.id);
      return new Response(bytes, {
        headers: {
          "content-type": mime,
          // Photo ids never change content; private so shared caches never keep them.
          "cache-control": "private, max-age=31536000, immutable",
          "x-content-type-options": "nosniff",
        },
      });
    }
    if (path === "/api/usage" && method === "GET") {
      await requireUser(db, request);
      const photosDb = env.PHOTOS_DB;
      if (!photosDb) return json(200, { photos: null });
      await ensureMigrated(photosDb, PHOTO_MIGRATIONS);
      return json(200, { photos: await photoUsage(photosDb), limitBytes: 500 * 1024 * 1024 });
    }

    // ---- one saved arrival card's file (its owner, or the trip when shared) ----
    const cardFile = /^\/api\/arrival-cards\/([A-Za-z0-9_-]+)$/.exec(path);
    if (cardFile && method === "GET") {
      const user = await requireUser(db, request);
      const { mime, bytes } = await readCardFile(
        db,
        await photosDatabase(env),
        cardFile[1]!,
        user.id,
      );
      return new Response(bytes, {
        headers: {
          "content-type": mime,
          // Passport details: the browser keeps no copy of its own. The app keeps one for
          // offline use, which signing out removes (src/lib/arrival-cards.ts).
          "cache-control": "private, no-store",
          "x-content-type-options": "nosniff",
        },
      });
    }

    // ---- one trip ----
    const trip = /^\/api\/trips\/([A-Za-z0-9_-]+)(?:\/([a-z-]+))?(?:\/([A-Za-z0-9_-]+))?$/.exec(
      path,
    );
    if (trip) {
      const user = await requireUser(db, request);
      const [, tripId, action, extra] = trip as unknown as [string, string, string?, string?];

      if (!action && method === "DELETE") {
        await deleteTrip(db, await optionalPhotosDatabase(env), tripId, user.id);
        return json(200, { ok: true });
      }
      if (action === "state" && method === "GET") {
        const since = Number(url.searchParams.get("since") ?? "0");
        return json(200, await tripState(db, tripId, user.id, Number.isFinite(since) ? since : 0));
      }
      if (action === "ops" && method === "POST") {
        const body = await readJson(request);
        return json(200, await applyOps(db, env.PHOTOS_DB, tripId, user.id, body["ops"]));
      }
      if (action === "prefs" && method === "PUT") {
        return json(200, {
          prefs: await saveMyPrefs(db, tripId, user.id, await readJson(request)),
        });
      }
      if (action === "copy" && method === "POST") {
        return json(201, await copyTrip(db, tripId, user.id));
      }
      if (action === "leave" && method === "POST") {
        await leaveTrip(db, await optionalPhotosDatabase(env), tripId, user.id);
        return json(200, { ok: true });
      }
      if (action === "transfer" && method === "POST") {
        await transferOwnership(db, tripId, user.id, (await readJson(request))["userId"]);
        return json(200, { ok: true });
      }
      if (action === "members" && extra && method === "PUT") {
        const { role } = await readJson(request);
        return json(200, await setMemberRole(db, tripId, user.id, extra, role));
      }
      if (action === "members" && extra && method === "DELETE") {
        const photosDb = await optionalPhotosDatabase(env);
        return json(200, await removeMember(db, photosDb, tripId, user.id, extra));
      }
      if (action === "links" && !extra && method === "GET") {
        return json(200, { links: await listLinks(db, tripId, user.id) });
      }
      if (action === "links" && !extra && method === "POST") {
        return json(201, await createLink(db, tripId, user.id, (await readJson(request))["role"]));
      }
      if (action === "links" && extra && method === "DELETE") {
        await revokeLink(db, tripId, user.id, extra);
        return json(200, { ok: true });
      }
      if (action === "arrival-cards" && !extra && method === "GET") {
        return json(200, { cards: await listCards(db, tripId, user.id) });
      }
      if (action === "arrival-cards" && !extra && method === "POST") {
        const files = () => photosDatabase(env);
        return json(201, { card: await createCard(db, files, tripId, user.id, request) });
      }
      if (action === "arrival-cards" && extra && method === "PUT") {
        const body = await readJson(request);
        return json(200, { card: await updateCard(db, tripId, extra, user.id, body) });
      }
      if (action === "arrival-cards" && extra && method === "DELETE") {
        await deleteCard(db, await optionalPhotosDatabase(env), tripId, extra, user.id);
        return json(200, { ok: true });
      }
      if (action === "photos" && method === "POST") {
        const photosDb = await photosDatabase(env);
        return json(201, await uploadPhoto(db, photosDb, tripId, user.id, request));
      }
    }

    throw new ApiError(404, "not-found");
  } catch (error) {
    if (error instanceof ApiError) return json(error.status, { error: error.code });
    if (error instanceof TripError || error instanceof GeoError) {
      return json(error.status, { error: error.code });
    }
    if (isDailyLimit(error)) return json(503, { error: "daily-limit" });
    console.error(error);
    return json(500, { error: "server-error" });
  }
}
