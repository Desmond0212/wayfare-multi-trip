# Wayfare

Plan trips to any country, on your own or together with friends. A mobile-first web app on
Cloudflare Pages + D1, built to cost $0.

- Design: [`docs/specs/2026-12-20-wayfare-design.md`](docs/specs/2026-12-20-wayfare-design.md)
- Screens: open [`docs/prototype/screens.html`](docs/prototype/screens.html) and
  [`docs/prototype/add-place-autofill.html`](docs/prototype/add-place-autofill.html) in a browser

## Status

| Step  | What                                                                          | State    |
| ----- | ----------------------------------------------------------------------------- | -------- |
| 1     | Google sign-in, sessions, database migrations, Your trips / Invites / Account | ✅ built |
| 2     | New trip wizard, trip home, country essentials, home currency                 | ✅ built |
| 3     | Plan, Places and Map per trip                                                 | ✅ built |
| 4     | Sharing: invite links, roles, sync, comments, view-only                       | ✅ built |
| 5     | Place auto-fill from a link or name (OpenStreetMap), your own photos          | ✅ built |
| 6     | Offline, Saigon backup import, packing lists                                  | ✅ built |
| later | Google Places auto-fill, switched on by adding a key                          |          |

## What it does

- **Your trips.** Trips you own and trips shared with you, each with its countries, dates and
  people. Copy any trip as a starting point, leave a shared one, or delete your own.
- **New trip wizard.** Pick one or more countries (and cities) in visiting order, dates,
  travellers and the currency for each country; or start from a copy of an earlier trip.
- **Trip home.** Countdown, next stop, and essentials per country: that country's currency
  (its own by default, or the one you chose in trip settings) with a converter, plugs and voltage, emergency numbers, time difference, driving side, calling code.
- **Plan.** Days with stops (places, notes), times and meal slots, a start point per day,
  walking or taxi legs with distance and time (Grab in countries that have it), drag stops to
  reorder them (mouse, touch or keyboard), or drop one on another day to move it there.
- **Places.** Paste a Google Maps link, any web link or a name; Wayfare fills in the name,
  coordinates, address, hours, website and a Wikimedia photo from OpenStreetMap and Wikidata.
  Filters by city and category, "Mine" stars, visited ticks, your own photos, comments.
- **Map.** All places with clusters, filters and your location; the list sits beside the map on
  wide and unfolded screens.
- **Sharing.** Invite links for "can edit" or "can view", roles (owner, editor, viewer) checked
  on the server, change roles, remove people, hand over ownership. Changes sync between phones
  every few seconds; you can see who is active.
- **Checklist.** A shared list for the group plus a private list only you see.
- **Offline.** The app installs to the home screen and keeps working from the copy saved on the
  phone; changes are sent when you're back online.
- **Saigon import.** Bring a backup file from the Saigon Travel Companion into a new trip.

### Screen sizes

- Phones (under 640 px): one column with a bottom tab bar.
- 640 px and up, including unfolded foldables: two panes (list and details, days and the day
  plan, list and map). On devices that report their hinge (the Viewport Segments API), the
  panes follow the hinge.
- 1024 px and up: the trip tabs move to a side rail.

## Run it on your computer

```
npm install
npm run dev        # open the local address Vite prints
```

- The dev server uses a **local D1 database** (the same engine as Cloudflare's), stored in
  `.wrangler/state`. Delete that folder to start fresh.
- Sign in with **"Sign in as Alex"** or **"Sign in as Mei"**. These two test accounts exist only on
  the dev server, so you can try sharing between two people (use two browser profiles).
- To try real Google sign-in locally, create `dev/.dev.vars` (gitignored) with
  `GOOGLE_CLIENT_ID=…` and `GOOGLE_CLIENT_SECRET=…`, and add
  `http://localhost:<port>/api/auth/google/callback` as a redirect URI in Google Cloud.

```
npm test           # API tests run against a real local D1
npm run typecheck
npm run lint
npm run build      # Cloudflare build
```

## Put it online (one-time setup, all free)

### 1. Databases

Cloudflare dashboard → **Storage & Databases → D1 → Create** two databases: `wayfare` and
`wayfare-photos`. Put their IDs in `D1_DATABASES` in `vite.config.ts` (IDs are not secret).
Tables are created automatically on first use.

### 2. Pages

Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git** → this repo.

- Production branch: `main`
- Build command: `npm run build`
- Build output directory: `dist`

### 3. Google sign-in

1. [Google Cloud console](https://console.cloud.google.com/) → create a project (no billing needed).
2. **APIs & Services → OAuth consent screen**:
   - User type: External.
   - App name: Wayfare. Add your email as the support email.
   - Scopes: only `openid`, `email`, `profile`. These are basic scopes, so the app needs no review by Google.
   - Publish the app ("In production") so people other than test users can sign in.
3. **Credentials → Create credentials → OAuth client ID** → Web application:
   - Authorised JavaScript origin: `https://<your-site>.pages.dev`
   - Authorised redirect URI: `https://<your-site>.pages.dev/api/auth/google/callback`
4. In Cloudflare: Pages project → **Settings → Variables and secrets** → add, as **Secret**,
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then redeploy.

## Free-tier limits

| Service        | Free limit                                              | Notes                                                      |
| -------------- | ------------------------------------------------------- | ---------------------------------------------------------- |
| D1             | 5M rows read, 100k written per day; 500 MB per database | Over the limit, queries fail until 00:00 UTC; never billed |
| Pages          | 500 builds per month                                    |                                                            |
| Google sign-in | Free                                                    | No billing account needed                                  |

## How it fits together

- `src/server.ts`: server entry. `/api/*` goes to `src/server/api.ts`, everything else to the app.
- `src/server/auth.ts`: Google sign-in (OAuth code flow with PKCE) and cookie sessions
  (HttpOnly, SameSite=Lax; only a SHA-256 of the token is stored).
- `src/server/migrations.ts`: database tables, applied automatically in order.
- `src/server/trips.ts`: trips, members, invite links, photos and the sync operations; every
  write checks the caller's role.
- `src/server/geo.ts`: place lookup (OpenStreetMap Nominatim, Wikidata, Wikimedia Commons) and
  Google Maps link parsing.
- `src/lib/trip-store.ts`: the phone's copy of a trip. Edits apply at once, are queued and sent
  in batches; other people's changes arrive by polling `GET /state?since=<version>`.
- `src/lib/trip-actions.ts`: every edit a screen can make to a trip.
- `src/lib/countries.ts`: country essentials (checked 2026-12; sources shown in the app).
- `src/routes/`: screens. `src/components/`: their parts. `src/lib/api-client.ts`: account,
  trip-list and sharing calls.
