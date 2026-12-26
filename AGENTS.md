## Hosting and deployment

Wayfare is served from Cloudflare Pages, which rebuilds whenever `main` on GitHub
(`Desmond0212/wayfare-multi-trip`) changes.

- **`main` is live.** Work on a branch and merge through a pull request; keep `main` building
  and its tests passing.
- **Don't rewrite pushed history.** No force pushes, and no rebasing, amending or squashing
  commits that are already on GitHub.
- **$0 rule.** Every service must stay on a free tier that needs no card. Flag anything that
  could cost money before using it.
- **Secrets.** Never put secret values in the repo. `GOOGLE_CLIENT_ID`,
  `GOOGLE_CLIENT_SECRET` and the optional `GEOAPIFY_API_KEY` are set in Cloudflare Pages →
  Settings → Variables and secrets. Never log a URL that carries the Geoapify key.
  For local Google sign-in, put them in `dev/.dev.vars` (gitignored).
- **Databases.** D1 bindings (`DB`, `PHOTOS_DB`) are set in `vite.config.ts`, which writes the
  deployed Cloudflare config; Pages then locks them in its dashboard.
- **Generated files.** Do not edit a file whose header says it is generated (for example
  `src/routeTree.gen.ts`).
- **Routing rules.** Cloudflare takes 100 rules for files that skip the server. `vite.config.ts` has one
  per folder (`/assets/*`, `/climate/*`); a new folder of files in `public/` needs its own.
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
- Only a view-only link works without an account, and only through `src/server/view-link.ts`: read-only,
  on its own addresses, listing the kinds of rows it shows. An edit link gives nothing away, not even
  the trip's name, until the person signs in. Why: the owner's rule that whoever can change a trip is
  somebody the group can see. Something new and private (another person's name, a comment) must not be
  added to `SHOWN`.
- Taking access away also turns off the links that would give it back, in the same batch: removing
  somebody turns off all of the trip's links, lowering them to "can view" the edit link. Nobody joins
  by opening a link: `JoinDialog` asks first. Why: the owner wants a removed person out for good, and a
  confirm step like a group chat's.
- On screen the `owner` role is the group's "Admin"; in code, the API and the database it stays `owner`.
  A trip can have several. One of them is the main admin (`MAIN_ADMIN` on the server, `mainAdmin()` in
  `src/lib/members.ts`): only that person chooses the admins, removes one, or deletes the trip. It is
  whoever `trip.created_by` names, so a change that takes an admin away ends with `settleAdmins`. Ask
  `mayManage()` before showing a control. Why: the owner wants the first admin to choose the others.
- Who may come in, stay or be an admin is part of the write itself (`stepDown`, `endMembership`,
  `createLink`, `acceptInvite`), not only checked before it. Why: a request sent in the same moment as
  a removal must not undo it (`group-races.test.ts`).
- When the server says a trip is closed (404 `trip-not-found`), its copy on the device goes too.
  Only a guest's own stars and walking limit stay, for a new link or for when they join.
- On the device a trip seen through a view-only link is `trip.guest` (also for somebody signed in who
  hasn't joined; `isStandIn(me)` tells the two apart): it has a store and a copy of its own
  (`getTripStore(tripId, guestToken)`, `wayfare:guest-trip:`), never a member's, and sends nothing.
  A screen or part for the group only is wrapped in `MembersOnly` or left out when `trip.guest`.
- Place facts are shown only with a source (OpenStreetMap, Wikipedia, Google, or a traveller)
  and a fetched date; missing facts read "Not yet verified" and are never guessed.
- Google Places content (rating, hours, photos) is never stored; only the `place_id`. A pasted
  Google link is read only for the name and pin written in it (and its redirects, never the
  page), and those only steer the OpenStreetMap search (`src/server/google-links.ts`).
- Place search follows Nominatim's usage policy: searches run only when the person asks (never
  as they type), one at a time per server, results cached in `geo_cache`, and a refusal pauses
  asking. Why: the public service blocks apps that don't, and it serves every Wayfare user.
- Geoapify (optional backup) results are credited "Search by Geoapify" where shown, and only
  its OpenStreetMap results are kept, saved as OpenStreetMap facts.
- The test sign-in (`/api/auth/dev`) exists only when `import.meta.env.DEV` is true.
- Dev-only code (`src/server/dev-env.ts`, wrangler) is imported only behind
  `import.meta.env.DEV`, so it never reaches the Cloudflare bundle.
- Filters and tabs live in URL search params. Why: shareable, survives refresh.
- Trip contents are read and changed only through `src/lib/trip-store.ts` (via
  `src/lib/trip-actions.ts`); screens never call the trip API directly. Why: one queue keeps
  offline edits, optimistic updates and sync in step.
- Device-only storage keys start with `wayfare:`; sign-out removes them all
  (`clearTripCopies`) except `wayfare:theme` and `wayfare:last-user`, a bare id that lets the next
  person's sign-in clear anything a second tab or slow download put back. Why: a shared phone must not keep the last person's trips or invite links.
- Saved arrival cards (`src/server/arrival-cards.ts`, `src/lib/arrival-cards.ts`) stay out of
  `trip-store`, trip copies and exports: they are one person's, private until shared, and only
  the person who saved one can change it. Why: they show passport details.
- Whether somebody goes is decided before anything of theirs is deleted (`endMembership`), and what
  can't be deleted then is hidden and tried again (`clearLeftCards`). Why: a person who has to stay
  lost their arrival card once when the files went first.
- Details typed for arrival cards live only in `src/lib/travellers.ts` (on the device) and are
  never sent to the server; health and criminal-record answers are never kept at all.
- Each country's arrival guide is one file in `src/lib/arrival-countries/`, picked up by
  `src/lib/arrival-form-data.ts`. Its link must be the government's own site, confirmed from a
  government page listed in `sources`; when a company runs the site for the government, name it in
  `runBy`. Guidance we couldn't confirm is marked `unconfirmed` or `noRule`, never guessed. When you
  re-check the data, update `ARRIVAL_CHECKED`.
- Visas and travel permits (K-ETA, ETA) are in `src/lib/permit-data.ts`, under the same rules, with
  their sources in the country's guide. They stay out of the guides because the trip's home screen
  shows them and must not load every guide. `applyDaysBefore` is the official advice when there is
  some; otherwise it's Wayfare's own margin, and `when` says so. Set `earliest` when a permit taken
  too soon would run out before the trip, and `closes` for the government's own last day. "Done" is
  a ticked line with exactly the permit's name on the person's own checklist.
- Weather (`src/lib/weather.ts`, Open-Meteo) is asked for by the browser with a city's rounded
  coordinates, at most hourly, two requests at a time through `askOpenMeteo` (the free service
  refuses more than five at once). Its free tier is for apps without ads or paid plans, and its
  licence needs a visible link to Open-Meteo.com next to its figures on every screen (`WeatherCredit`).
  A forecast never reaches past what the service gives, and an average is never called a forecast.
- Where averages and seasons come from is on `/sources` (linked from More), not on the weather card:
  the owner wants the card free of source notes. What to bring isn't on it either: the owner wants
  that in More, on the checklist (`WhatToBring.tsx`). The page lists `ZONES` and `STORMS` by itself; a
  new kind of weather data needs its credit added there.
- Weather motion lives in `src/weather-motion.css`. It only adds to what's there: everything must
  show with "reduce motion" on, and parts off the screen hold still (`OnScreen`).
- Light and dark: `src/lib/theme.ts` keeps the choice on the device (light unless chosen) and puts
  the `dark` class on `<html>`. Use the colour tokens of `src/styles.css`, which have a value for
  each; a fixed colour needs its own `dark:` one. Dark mode is plain dark grey, never dark green (the
  owner's choice); mint is only for buttons, links and what's selected. `theme.test.ts` checks both
  that and that text stays readable.
- How to get from stop to stop is decided in `src/lib/travel.ts` (numbers marked "ours" are judgement;
  tune them there) and worded in `src/components/plan/hop-text.ts`. Never show a time nobody gave:
  without a timetable the plan says so and suggests nothing, not even a taxi. Driving times are shown
  only as `driveRange`, because the routing service knows no traffic.
- A saved way to travel (`stop.travel`) names its two points and counts only between them. Nothing is
  saved for a hop that starts from the phone's own location: not in the trip, where everyone would
  see it, and not on the device (`keep: false` in `routing.ts` and `transit.ts`).
- A module that keeps its own copy of something in memory registers with `onForget` (`saved.ts`), or
  the last person's data comes back after they sign out.
- Trains and buses (`src/lib/transit.ts`) come from Transitous, asked by the browser, never through our
  server. It is for open-source, non-commercial apps with light use (over 720 requests a day, the owner
  has to write to them in person), so the repository stays public under its MIT licence (`LICENSE`).
  It wants a visible link to its sources wherever its times show (`TransitCredit`). It may refuse or
  stop: the plan must work without it. Before asking for more, check that a day still needs few
  requests. `NO_TIMETABLE` and `GAPS` list what it can't answer; re-check them now and then.
- The routing service (`src/lib/routing.ts`) allows one request a second and asks for a link to
  openstreetmap.org/fixthemap (on `/sources`).
- Links that open a map app come from `src/lib/map-links.ts`: Google Maps doesn't work in mainland
  China and has no walking or driving in South Korea.
- "What's usual" is official monthly averages: `public/climate/*.json`, written only by
  `scripts/build-climate.mjs` (run it about once a year), from the WMO's World Weather Information
  Service and, for Taiwan, its weather service's open data. Both ask for credit and unchanged
  figures. The script corrects positions and heights the service has wrong: check a town finds its
  own averages after a rebuild. Places without an official city nearby get an estimate, labelled as
  one.
- Seasons and storm seasons with official dates are in `src/lib/season-data.ts`, each with the page
  it came from. Leave a country out rather than guess: `src/lib/seasons.ts` then uses the calendar
  seasons or the place's own monthly rain. A test compares every zone with the official rain. When
  you re-check the data, update `SEASONS_CHECKED`.
- Leaflet is imported only in `src/components/map/TripMap.tsx` (the trip map, the
  `PinPickerMap` for setting a place's pin and the `RouteMap` of a train or bus route), loaded lazily
  on the client through `src/components/map/LazyTripMap.tsx`. Why: Leaflet touches `window` at import.
- A place's pin is only ever what the free map returned or where the traveller put it (tap, drag,
  "pin the middle", or "pin where I am"). A searched street or a pasted link's pin only moves the
  map; it never becomes the pin by itself. Why: data honesty.
- The service worker is generated by `vite-plugin-pwa` and registered only from
  `src/lib/pwa-register.ts`.
- Outside links use `src/components/ExternalLink.tsx`. Why: guarantees `target="_blank"` with
  `rel="noopener noreferrer"`.
- Layouts work at 360 px, split into two panes from 640 px (`.fold-split` follows a foldable's
  hinge) and add the side rail from 1024 px.
- iPhone Duo keeps its status bar in a column down the side, over the app. Whatever is `fixed` to the
  screen, or as wide or high as it, uses the variables of `src/screen-edges.css` (`--bar-left`,
  `--bar-right`, `--bar-top`, `--safe-top`, `--floor`, `--page-width`, `--page-height`) instead of 0,
  `100vw`, `100svh` or `env(safe-area-inset-top)`. They change nothing on other phones, and it must stay
  that way (the owner's choice). Choose layouts
  with `sm:`, `xs:` or `useIsWide()`: they leave out a closed iPhone Duo, which has less room than its
  size says. Put `xs:` before any `min-[…px]:` from 400 to 466 px. `screen-edges.test.ts` checks this.
- A phone held sideways has hardly any height (`low:`, `useIsLow()`): put things beside each other there,
  and keep buttons above the tabs. Menus and pop-ups get their greatest height from
  `components/ui`, so they always stay on the screen.
- Opening, closing or turning a phone swaps the sheet for the side pane, which starts what's in it
  afresh. State somebody typed about a place goes through `useKept` (`KeepTyping.tsx`), which the
  Places and Map screens hold above that switch. Why: it's lost otherwise.
- A form can stay open for a long time, so it saves only the fields that differ from what it opened with
  (`changed` in `PlaceForm.tsx`). Why: the rest may be older than what another traveller has saved since.
