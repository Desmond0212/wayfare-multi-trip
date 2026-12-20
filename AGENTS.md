## Hosting and deployment

Wayfare is served from Cloudflare Pages, which rebuilds whenever `main` on GitHub
(`Desmond0212/wayfare-multi-trip`) changes.

- **`main` is live.** Work on a branch and merge through a pull request; keep `main` building
  and its tests passing.
- **Don't rewrite pushed history.** No force pushes, and no rebasing, amending or squashing
  commits that are already on GitHub.
- **$0 rule.** Every service must stay on a free tier that needs no card. Flag anything that
  could cost money before using it.
- **Secrets.** Never put secret values in the repo. `GOOGLE_CLIENT_ID` and
  `GOOGLE_CLIENT_SECRET` are set in Cloudflare Pages → Settings → Variables and secrets.
  For local Google sign-in, put them in `dev/.dev.vars` (gitignored).
- **Databases.** D1 bindings (`DB`, `PHOTOS_DB`) are set in `vite.config.ts`, which writes the
  deployed Cloudflare config; Pages then locks them in its dashboard.
- **Generated files.** Do not edit a file whose header says it is generated (for example
  `src/routeTree.gen.ts`).
- **Build config.** `@lovable.dev/vite-tanstack-config` is kept because it is proven on Pages.
  Replacing it is its own change, tested on a Cloudflare build.

## Project rules

- The design lives in `docs/specs/`; screens in `docs/prototype/`. Keep them in step with the code.
- API code lives in `src/server/` and is reached only through `src/server.ts`. On Cloudflare the
  entry receives the request only, so bindings come from `resolveEnv` (fetch env, request
  runtime or `globalThis.__env__`). Why: `env` is undefined in the deployed build.
- Database changes are appended to `MIGRATIONS` in `src/server/migrations.ts`; never edit or
  reorder one that has reached `main`. Why: they run automatically on first use in production.
- Every API write checks the caller's role on the server. Hiding a button is not enough.
- Tokens (sessions, invite links) are stored only as SHA-256 hashes.
- Place facts are shown only with a source (OpenStreetMap, Wikipedia, Google, or a traveller)
  and a fetched date; missing facts read "Not yet verified" and are never guessed.
- Google Places content (rating, hours, photos) is never stored; only the `place_id`.
- The test sign-in (`/api/auth/dev`) exists only when `import.meta.env.DEV` is true.
- Dev-only code (`src/server/dev-env.ts`, wrangler) is imported only behind
  `import.meta.env.DEV`, so it never reaches the Cloudflare bundle.
- Filters and tabs live in URL search params. Why: shareable, survives refresh.
