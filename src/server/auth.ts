import { base64Url, hashToken, newId, randomToken, sha256 } from "@/server/crypto";
import type { D1Database } from "@/server/db";

export const SESSION_COOKIE = "wf_session";
const OAUTH_COOKIE = "wf_oauth";
const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const GOOGLE_AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_USERINFO = "https://openidconnect.googleapis.com/v1/userinfo";

/** Test accounts for the local dev server only (see devSignIn). */
export const DEV_USERS = {
  alex: { name: "Alex Tester", email: "alex@example.test" },
  mei: { name: "Mei Tester", email: "mei@example.test" },
  sam: { name: "Sam Tester", email: "sam@example.test" },
} as const;
export type DevUserKey = keyof typeof DEV_USERS;

export interface SessionUser {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  /** How this account signs in; "dev" is a local test account. */
  provider: "google" | "dev";
}

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
}

// ---------- cookies ----------

export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name)
      return decodeURIComponent(part.slice(index + 1).trim());
  }
  return undefined;
}

function cookie(
  request: Request,
  name: string,
  value: string,
  options: { maxAge: number; path?: string },
): string {
  // Browsers drop Secure cookies on plain-http dev servers in some cases, so only mark them
  // Secure when the site is served over https (always true on Cloudflare).
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${name}=${encodeURIComponent(value)}; Path=${options.path ?? "/"}; Max-Age=${options.maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

/** Only same-site paths, so a sign-in link can't bounce the user to another site. */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  return value;
}

// ---------- sessions ----------

export async function createSession(
  db: D1Database,
  request: Request,
  userId: string,
): Promise<string> {
  const token = randomToken();
  const now = Date.now();
  await db
    .prepare(
      "INSERT INTO session (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    )
    .bind(await hashToken(token), userId, now, now + SESSION_DAYS * DAY_MS)
    .run();
  return cookie(request, SESSION_COOKIE, token, { maxAge: SESSION_DAYS * 24 * 60 * 60 });
}

export async function sessionUser(db: D1Database, request: Request): Promise<SessionUser | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const row = await db
    .prepare(
      `SELECT u.id, u.name, u.email, u.avatar_url, u.google_sub FROM session s JOIN user u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`,
    )
    .bind(await hashToken(token), Date.now())
    .first<{
      id: string;
      name: string;
      email: string | null;
      avatar_url: string | null;
      google_sub: string | null;
    }>();
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    avatarUrl: row.avatar_url,
    provider: row.google_sub?.startsWith("dev:") ? "dev" : "google",
  };
}

export async function endSession(db: D1Database, request: Request): Promise<string> {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) {
    await db
      .prepare("DELETE FROM session WHERE token_hash = ?")
      .bind(await hashToken(token))
      .run();
  }
  return cookie(request, SESSION_COOKIE, "", { maxAge: 0 });
}

// ---------- users ----------

async function upsertUser(
  db: D1Database,
  key: { googleSub: string },
  profile: { name: string; email: string | null; avatarUrl: string | null },
): Promise<string> {
  const now = Date.now();
  const existing = await db
    .prepare("SELECT id FROM user WHERE google_sub = ?")
    .bind(key.googleSub)
    .first<{ id: string }>();
  if (existing) {
    await db
      .prepare("UPDATE user SET name = ?, email = ?, avatar_url = ?, updated_at = ? WHERE id = ?")
      .bind(profile.name, profile.email, profile.avatarUrl, now, existing.id)
      .run();
    return existing.id;
  }
  const id = newId();
  await db.batch([
    db
      .prepare(
        `INSERT INTO user (id, google_sub, email, name, avatar_url, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, key.googleSub, profile.email, profile.name, profile.avatarUrl, now, now),
    db.prepare("INSERT INTO user_pref (user_id) VALUES (?)").bind(id),
  ]);
  return id;
}

/** Local dev server only: signs in as a fixed test account without Google. */
export async function devSignIn(
  db: D1Database,
  request: Request,
  who: DevUserKey,
): Promise<string> {
  const profile = DEV_USERS[who];
  const userId = await upsertUser(
    db,
    { googleSub: `dev:${who}` },
    { name: profile.name, email: profile.email, avatarUrl: null },
  );
  return createSession(db, request, userId);
}

// ---------- Google sign-in (authorization code flow with PKCE) ----------

function redirectUri(request: Request): string {
  return `${new URL(request.url).origin}/api/auth/google/callback`;
}

export async function googleStart(
  request: Request,
  google: GoogleConfig,
): Promise<{ location: string; setCookie: string }> {
  const url = new URL(request.url);
  const state = randomToken(16);
  const verifier = randomToken(32);
  const challenge = base64Url(await sha256(verifier));
  const returnTo = safeReturnTo(url.searchParams.get("returnTo"));

  const authorize = new URL(GOOGLE_AUTHORIZE);
  authorize.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: redirectUri(request),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();

  const pending = JSON.stringify({ state, verifier, returnTo });
  return {
    location: authorize.toString(),
    setCookie: cookie(request, OAUTH_COOKIE, pending, { maxAge: 600, path: "/api/auth" }),
  };
}

export class SignInError extends Error {}

/** Finishes Google sign-in. Returns where to go next and the cookies to set. */
export async function googleCallback(
  db: D1Database,
  request: Request,
  google: GoogleConfig,
  fetchImpl: typeof fetch = fetch,
): Promise<{ returnTo: string; setCookies: string[] }> {
  const url = new URL(request.url);
  const clearPending = cookie(request, OAUTH_COOKIE, "", { maxAge: 0, path: "/api/auth" });

  let pending: { state?: unknown; verifier?: unknown; returnTo?: unknown } = {};
  try {
    pending = JSON.parse(readCookie(request, OAUTH_COOKIE) ?? "{}");
  } catch {
    // treated as missing below
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error")) throw new SignInError("cancelled");
  if (
    !code ||
    !state ||
    typeof pending.state !== "string" ||
    typeof pending.verifier !== "string" ||
    pending.state !== state
  ) {
    throw new SignInError("state-mismatch");
  }

  const tokenResponse = await fetchImpl(GOOGLE_TOKEN, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: google.clientId,
      client_secret: google.clientSecret,
      redirect_uri: redirectUri(request),
      grant_type: "authorization_code",
      code_verifier: pending.verifier,
    }).toString(),
  });
  if (!tokenResponse.ok) throw new SignInError("token-exchange-failed");
  const tokens = (await tokenResponse.json()) as { access_token?: unknown };
  if (typeof tokens.access_token !== "string") throw new SignInError("token-exchange-failed");

  // Profile comes straight from Google over TLS with the fresh access token.
  const profileResponse = await fetchImpl(GOOGLE_USERINFO, {
    headers: { authorization: `Bearer ${tokens.access_token}` },
  });
  if (!profileResponse.ok) throw new SignInError("profile-failed");
  const profile = (await profileResponse.json()) as {
    sub?: unknown;
    email?: unknown;
    email_verified?: unknown;
    name?: unknown;
    picture?: unknown;
  };
  if (typeof profile.sub !== "string" || !profile.sub) throw new SignInError("profile-failed");

  const email =
    typeof profile.email === "string" && profile.email_verified === true ? profile.email : null;
  const name =
    typeof profile.name === "string" && profile.name.trim()
      ? profile.name.trim()
      : (email?.split("@")[0] ?? "Traveller");
  const avatarUrl =
    typeof profile.picture === "string" && profile.picture.startsWith("https://")
      ? profile.picture
      : null;

  const userId = await upsertUser(db, { googleSub: profile.sub }, { name, email, avatarUrl });
  const sessionCookie = await createSession(db, request, userId);
  return {
    returnTo: safeReturnTo(typeof pending.returnTo === "string" ? pending.returnTo : "/"),
    setCookies: [sessionCookie, clearPending],
  };
}
