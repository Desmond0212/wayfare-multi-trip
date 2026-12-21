import { getPlatformProxy } from "wrangler";
import type { D1Database } from "@/server/db";

/** Fresh, in-memory local D1s (the same engine as Cloudflare's) for one test file. */
export async function localD1(): Promise<{
  db: D1Database;
  photosDb: D1Database;
  dispose: () => Promise<void>;
}> {
  const proxy = await getPlatformProxy({ configPath: "dev/wrangler.dev.jsonc", persist: false });
  const env = proxy.env as { DB: D1Database; PHOTOS_DB: D1Database };
  return { db: env.DB, photosDb: env.PHOTOS_DB, dispose: () => proxy.dispose() };
}
