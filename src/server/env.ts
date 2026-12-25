import { isD1, type D1Database } from "@/server/db";

/** Bindings and secrets the server reads. Secrets are set in Cloudflare, never in the repo. */
export interface AppEnv {
  DB?: D1Database;
  PHOTOS_DB?: D1Database;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Optional. Geoapify's free-plan key: place search keeps working when OpenStreetMap refuses. */
  GEOAPIFY_API_KEY?: string;
}

/**
 * On Cloudflare the server entry receives the request only, so the bindings may sit on the
 * fetch `env`, on the request's runtime, or on `globalThis.__env__`. Take the first that has them.
 */
export function resolveEnv(request: Request, env: unknown): AppEnv {
  const candidates = [
    env,
    (request as { runtime?: { cloudflare?: { env?: unknown } } }).runtime?.cloudflare?.env,
    (globalThis as { __env__?: unknown }).__env__,
  ];
  const found = candidates.find(
    (candidate): candidate is AppEnv =>
      typeof candidate === "object" && candidate !== null && isD1((candidate as AppEnv).DB),
  );
  const base = (found ??
    candidates.find((c) => typeof c === "object" && c !== null) ??
    {}) as AppEnv;
  return base;
}
