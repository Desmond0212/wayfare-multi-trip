import { getPlatformProxy } from "wrangler";
import type { D1Database } from "@/server/db";

/** A fresh, in-memory local D1 (the same engine as Cloudflare's) for one test file. */
export async function localD1(): Promise<{ db: D1Database; dispose: () => Promise<void> }> {
  const proxy = await getPlatformProxy({ configPath: "dev/wrangler.dev.jsonc", persist: false });
  return { db: (proxy.env as { DB: D1Database }).DB, dispose: () => proxy.dispose() };
}
