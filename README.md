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
  drag stops to reorder them (mouse, touch or keyboard), or drop one on another day to move it
  there.
- **Getting around.** Between two stops the plan says how to go and how long it takes: on foot, by
  public transport or by car, whichever suits that hop and how far you'd walk. Tap it to compare
  all three, see up to three train and bus routes with their lines, changes and steps, try another
  time ("Leave at", "Be there by"), and pick one for everybody. A day can prefer public transport
  or a car. With a time on a stop it says when to leave, and warns when two times are too close.
  Where no timetable is known it says so, opens the map app that works there (Amap and Baidu in
  China, KakaoMap and Naver Map in Korea, else Google Maps) and lets you type the minutes.
- **Places.** Paste a Google Maps link (short, app, desktop or `share.google` links), any web
  link, a name or coordinates; Wayfare reads the place's name from the link and fills in the
  coordinates, address, hours, website and a Wikimedia photo from OpenStreetMap and Wikidata.
  Places missing from OpenStreetMap are added by hand, pre-filled with the name it read, and
  pinned on a map: tap the spot, drag the pin, search a street nearby, or pin where you stand.
  Filters by city and category, "Mine" stars, visited ticks, your own photos, comments.
- **Map.** All places with clusters, filters and your location; the list sits beside the map on
  wide and unfolded screens.
- **Sharing.** Invite links for "can edit" or "can view", roles (admin, can edit, can view) checked
  on the server. Changes sync between phones every few seconds. A trip shows its people like a group
  chat: faces and names on its home, and a tap for the full list with roles and who is editing now.
  Whoever made the trip is the group's admin: they add and remove people, change what each can do,
  and can make others admins who do the same. Only the main admin chooses the admins and can delete
  the trip. Opening an invite link asks before joining. Removing somebody closes
  the trip to them and turns off its invite links, so an old one can't let them back in.
- **Looking without an account.** A view-only link opens the trip straight away: plan, places and
  map, but not the group, comments, checklists or arrival cards. An edit link asks people to sign
  in or register first and shows nothing of the trip until they do.
- **Checklist (More).** A shared list for the group plus a private list only you see. Above them,
  what to bring for the weather on your dates, for all places together, to add with one tap.
- **Arrival cards (More).** For each country of the trip: whether a card is needed, when it
  opens for your dates, and the government's own link. Type your passport and travel details
  once (they stay on the device), see what each question means and what a Malaysian passport
  holder puts, copy the answers across, or look at a filled-in sample. Save the finished QR code,
  PDF or reference number: private by default, viewable offline, and shareable with the trip or
  through the phone's share sheet.
- **Visas and permits.** When a country on the trip asks a Malaysian passport holder for a visa or a
  travel permit first (such as Korea's K-ETA), the trip's home page says so, with the date to apply
  by and a button to the government's own application page. The country's page adds who needs it,
  the cost and what to have ready. Marking it as done takes the reminder away.
- **Weather and season.** The trip's home shows each place on your dates: the weather there right
  now as a moving picture, the season with its icon, whether it's changing, whether it's the rainy
  season (or typhoon, hurricane or cyclone season), the live forecast up to 16 days ahead, and
  what's usual for those months from official averages. The Plan shows each day's forecast.
  More → About links to a page with every source: Open-Meteo.com for forecasts, national weather services through the WMO's World Weather
  Information Service for averages, and for Taiwan: Central Weather Administration, 2024, Monthly
  average - Ground station data (C-B0027-001). The Open Data is made available to the public under
  the Open Government Data License, User can make use of it when complying to the condition and
  obligation of its terms. https://data.gov.tw/license
- **Light and dark.** Light to start with. The moon on Your trips switches to dark, and so does
  Appearance in Account and in a trip's More tab. Each device keeps its own choice.
- **Offline.** The app installs to the home screen and keeps working from the copy saved on the
  phone; changes are sent when you're back online.
- **Saigon import.** Bring a backup file from the Saigon Travel Companion into a new trip.

### Screen sizes

- Phones (under 640 px): one column with a bottom tab bar.
- 640 px and up, including unfolded foldables: two panes (list and details, days and the day
  plan, list and map). On devices that report their hinge (the Viewport Segments API), the
  panes follow the hinge.
- iPhone Duo: its clock, signal and camera are in a column down one side (a row at the top when
  it's open and upright). Every screen, bar, sheet and dialog stays clear of it.
- Phones held sideways: the calendar shows its month beside the buttons, so both fit. Where a
  wide screen has too little room beside the field, it covers the field rather than lose a week.
- Opening, closing or turning the phone keeps the place that's open and anything half-typed about it.
  Saving sends only what was changed, so somebody else's change to the rest of the place stays.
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

### 4. Place search backup (optional, recommended)

Place search uses OpenStreetMap's free Nominatim service, which sometimes refuses busy cloud
servers such as Cloudflare's. A free Geoapify key lets search carry on when that happens:

1. Sign up at [myprojects.geoapify.com](https://myprojects.geoapify.com/) (free plan: 3,000
   searches a day, no card), create a project and copy its API key.
2. In Cloudflare: Pages project → **Settings → Variables and secrets** → add, as **Secret**,
   `GEOAPIFY_API_KEY`, then redeploy.

Without it, Wayfare still works; when OpenStreetMap is busy it says so and offers to add the
place by hand. When Geoapify answers, results are credited "Search by Geoapify".

## Free-tier limits

| Service        | Free limit                                                 | Notes                                                      |
| -------------- | ---------------------------------------------------------- | ---------------------------------------------------------- |
| D1             | 5M rows read, 100k written per day; 500 MB per database    | Over the limit, queries fail until 00:00 UTC; never billed |
| Pages          | 500 builds per month                                       |                                                            |
| Google sign-in | Free                                                       | No billing account needed                                  |
| Nominatim      | 1 search a second for the whole app; no search-as-you-type | Results cached a week in D1; busy answers pause it a while |
| Geoapify       | 3,000 searches a day                                       | Optional backup; no card; must be credited                 |
| Transitous     | 20 requests a minute per person; light use                 | Trains and buses. Open-source, non-commercial apps only    |
| FOSSGIS OSRM   | 1 request a second; light use                              | Walking and driving; answers kept on the device            |
| Open-Meteo     | 10,000 requests a day                                      | Forecasts; non-commercial only; must be credited           |

## How it fits together

- `src/server.ts`: server entry. `/api/*` goes to `src/server/api.ts`, everything else to the app.
- `src/server/auth.ts`: Google sign-in (OAuth code flow with PKCE) and cookie sessions
  (HttpOnly, SameSite=Lax; only a SHA-256 of the token is stored).
- `src/server/migrations.ts`: database tables, applied automatically in order.
- `src/server/view-link.ts`: what a view-only link shows without an account.
- `src/server/trips.ts`: trips, members, invite links, photos and the sync operations; every
  write checks the caller's role.
- `src/server/geo.ts`: place lookup (OpenStreetMap Nominatim with a D1 cache, optional
  Geoapify backup, Wikidata, Wikimedia Commons).
- `src/server/google-links.ts`: reads the place name and pin from Google links and their
  redirects, never Google's pages.
- `src/lib/trip-store.ts`: the phone's copy of a trip. Edits apply at once, are queued and sent
  in batches; other people's changes arrive by polling `GET /state?since=<version>`.
- `src/lib/trip-actions.ts`: every edit a screen can make to a trip.
- `src/lib/travel.ts`: which way to get from stop to stop, and how long it takes.
  `src/lib/transit.ts` asks Transitous for trains and buses, `src/lib/routing.ts` FOSSGIS's OSRM
  for walks and drives, and `src/lib/map-links.ts` opens the right map app.
- `src/lib/countries.ts`: country essentials (checked 2026-12; sources shown in the app).
- `src/routes/`: screens. `src/components/`: their parts. `src/lib/api-client.ts`: account,
  trip-list and sharing calls.

## Licence

The code is under the [MIT licence](LICENSE). The data keeps its owners' terms:

- `public/climate/`: monthly averages from the World Weather Information Service (WMO) and Taiwan's
  Central Weather Administration. Credit them and leave the figures as they are.
- `src/test/transit-answers.json`: a few saved answers from Transitous, for the tests. The
  timetables belong to the operators on https://transitous.org/sources/, the places to
  OpenStreetMap contributors.

The live app also asks free services that set their own rules, listed under
[Free-tier limits](#free-tier-limits). Two of them, Transitous and Open-Meteo, are for
non-commercial use only: a paid version, or one with ads, needs other sources.
