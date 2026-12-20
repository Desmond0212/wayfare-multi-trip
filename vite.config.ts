// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Kept from the Saigon app because it is proven to deploy on Cloudflare Pages; replacing it is
// its own change, tested on a Cloudflare build.
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression: hosting already compresses at the edge.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

/**
 * The build writes the Cloudflare settings file, and Pages then locks bindings in its dashboard,
 * so the databases are bound here, not in the dashboard. Database IDs are identifiers, not
 * secrets: they only work with the account's own Cloudflare credentials.
 *
 * Until the IDs are filled in, the site builds and the API answers "database-not-set-up".
 */
const D1_DATABASES: { binding: string; database_name: string; database_id: string }[] = [
  // { binding: "DB", database_name: "wayfare", database_id: "<id>" },
  // { binding: "PHOTOS_DB", database_name: "wayfare-photos", database_id: "<id>" },
];

// Declared apart from defineConfig, as in the Saigon app: nitro accepts `wrangler` here at
// runtime, but the config package's types don't list it.
const nitro = {
  cloudflare: {
    nodeCompat: true,
    deployConfig: true,
    wrangler: { d1_databases: D1_DATABASES },
  },
};

export default defineConfig({
  nitro,
  tanstackStart: {
    // Use src/server.ts (API routes + SSR error wrapper) as the server entry.
    server: { entry: "server" },
  },
});
