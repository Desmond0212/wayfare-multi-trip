/**
 * Local dev server only: a real local D1 (Miniflare via wrangler), kept in .wrangler/state so
 * data survives restarts. Never imported by the Cloudflare build (see src/server.ts).
 */
import { getPlatformProxy } from "wrangler";
import type { AppEnv } from "@/server/env";

let proxy: Promise<AppEnv> | undefined;

export function devEnv(): Promise<AppEnv> {
  proxy ??= getPlatformProxy({ configPath: "dev/wrangler.dev.jsonc", persist: true }).then(
    (p) =>
      ({
        ...(p.env as AppEnv),
        // Optional: put Google test credentials in dev/.dev.vars (gitignored) to try real sign-in.
        GOOGLE_CLIENT_ID: process.env["GOOGLE_CLIENT_ID"] ?? (p.env as AppEnv).GOOGLE_CLIENT_ID,
        GOOGLE_CLIENT_SECRET:
          process.env["GOOGLE_CLIENT_SECRET"] ?? (p.env as AppEnv).GOOGLE_CLIENT_SECRET,
        GEOAPIFY_API_KEY: process.env["GEOAPIFY_API_KEY"] ?? (p.env as AppEnv).GEOAPIFY_API_KEY,
      }) as AppEnv,
  );
  return proxy;
}
