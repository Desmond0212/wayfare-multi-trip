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
import { VitePWA } from "vite-plugin-pwa";

/**
 * Cloudflare Pages builds with the `cloudflare-pages` preset (it sets CF_PAGES), which publishes
 * `dist/`; local builds use `.output/public`. The service worker must be written where the
 * published files are, or the live site never serves it.
 */
const publicDir = process.env["CF_PAGES"] ? "dist" : ".output/public";

/**
 * The build writes the Cloudflare settings file, and Pages then locks bindings in its dashboard,
 * so the databases are bound here, not in the dashboard. Database IDs are identifiers, not
 * secrets: they only work with the account's own Cloudflare credentials.
 *
 * Without these bindings the site still builds and the API answers "database-not-set-up".
 */
const D1_DATABASES: { binding: string; database_name: string; database_id: string }[] = [
  { binding: "DB", database_name: "wayfare", database_id: "d8d034fb-2154-4dd3-89f4-1f82616d8156" },
  {
    binding: "PHOTOS_DB",
    database_name: "wayfare-photos",
    database_id: "0fdf4625-d756-4d91-bbff-687a89ad167b",
  },
];

// Declared apart from defineConfig, as in the Saigon app: nitro accepts `wrangler` here at
// runtime, but the config package's types don't list it.
const nitro = {
  cloudflare: {
    nodeCompat: true,
    deployConfig: true,
    wrangler: { d1_databases: D1_DATABASES },
    // One rule for all the climate files: Cloudflare takes 100 rules at most, and files without
    // one go through the server and use up its free daily requests.
    pages: { routes: { exclude: ["/climate/*"] } },
  },
};

export default defineConfig({
  nitro,
  tanstackStart: {
    // Use src/server.ts (API routes + SSR error wrapper) as the server entry.
    server: { entry: "server" },
  },
  vite: {
    plugins: [
      // Offline app shell. Registration happens only in src/lib/pwa-register.ts.
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null,
        devOptions: { enabled: false },
        manifest: false,
        filename: "sw.js",
        outDir: publicDir,
        workbox: {
          navigateFallback: null,
          globPatterns: ["**/*.{js,css,svg,png,jpg,webmanifest}"],
          // The Pages build keeps its server code in dist/_worker.js; it is never served.
          globIgnores: ["_worker.js/**"],
          runtimeCaching: [
            {
              // Screens (never the API: sign-in redirects and data must always be live).
              urlPattern: ({ request, url }) =>
                request.mode === "navigate" && !url.pathname.startsWith("/api/"),
              handler: "NetworkFirst",
              // "?country=TH" is the same screen: its copy opens for every search.
              options: { matchOptions: { ignoreSearch: true } },
            },
            {
              urlPattern: ({ url, sameOrigin }) =>
                sameOrigin && url.pathname.startsWith("/assets/"),
              handler: "CacheFirst",
              options: { cacheName: "hashed-assets" },
            },
          ],
        },
      }),
    ],
  },
});
