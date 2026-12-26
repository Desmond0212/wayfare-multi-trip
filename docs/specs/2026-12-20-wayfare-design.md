# Wayfare: multi-country shared travel companion (design)

Date: 2026-12-20 · Status: approved; step 1 built
Prototype: `docs/prototype/screens.html` (screens 1–9) and `docs/prototype/add-place-autofill.html` (A–D)

## Goal

A mobile-first web app for planning and travelling any number of trips in any country, on
your own or with other people. It grows out of the Saigon Travel Companion and keeps that app's
plan, map, routing, offline and data-honesty behaviour, but is no longer limited to one trip in
one city on one device.

## Hard constraints

- **$0, with no card on file anywhere.** Every service must be free without adding a payment
  method. Anything that would cost money is flagged first, not used quietly.
- **Data honesty:** a place fact is shown only when it has a source. Every fact carries its
  source (OpenStreetMap, Wikipedia, Google later, or the traveller who typed it) and the date it
  was fetched. Missing facts read "Not yet verified" and are never guessed.
- **Permissions are enforced on the server.** Hiding a button is only the UI side; the API checks
  role on every write.
- Secrets live in Cloudflare (Pages → Settings → Variables and secrets), never in the repo.

## Stack

| Concern         | Choice                                                                            | Free-tier note                                                                                                          |
| --------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| App             | TanStack Start + React 19 + Tailwind v4 + shadcn (same as Saigon)                 | n/a                                                                                                                     |
| Hosting         | Cloudflare Pages, auto-deploy from `main`                                         | 500 builds/month                                                                                                        |
| Database        | Cloudflare D1 (`DB` binding)                                                      | 500 MB per database, 5M rows read and 100k written per day; over the limit, queries fail until 00:00 UTC (never billed) |
| Auth            | Own Google sign-in (OAuth code flow + PKCE), sessions in D1                       | Google OAuth needs no billing                                                                                           |
| User photos     | Resized on device to ≈150 KB WebP, stored as BLOBs in a separate D1 (`PHOTOS_DB`) | R2 would need a card; each D1 holds 500 MB (≈3,300 photos)                                                              |
| Maps            | Leaflet + OpenStreetMap tiles                                                     | per OSM tile policy                                                                                                     |
| Routes          | `routing.openstreetmap.de` (as Saigon)                                            | public, rate-limited, cached                                                                                            |
| Trains, buses   | Transitous from the browser                                                       | no key; open-source, non-commercial apps, light use; credit link needed                                                 |
| Place auto-fill | Nominatim + Wikidata/Wikimedia Commons; Google Places later                       | 1 req/s to Nominatim                                                                                                    |
| Money           | ExchangeRate-API Open Access (as Saigon), any home currency                       | daily rate                                                                                                              |
| Country facts   | Bundled dataset with a source per field                                           | no network                                                                                                              |
| Weather         | Open-Meteo forecast from the browser; WMO monthly averages bundled per country    | no key; free without ads or paid plans, under 10,000 calls/day; credit link needed                                      |

Sign-in is written in-house rather than with an auth library: with one provider and no
passwords or email it is about 250 lines, fully tested, and has no database adapter to trust.
Email sign-in and emailed invites are out: sending mail to other people needs a domain we
own. Invites are links the traveller shares themselves (WhatsApp, Telegram…).

## Screens

1. **Sign in:** Continue with Google. After sign-in you return to where you were (for example, an invite).
2. **My trips:** Upcoming / Shared with me / Past. Each card shows the trip, its dates, a countdown, the group (faces and first names) and your role. "+ New trip".
3. **New trip:** 3 steps.
   - **Where:** one or more countries, each with cities picked from a Nominatim search.
   - **When:** dates; one day is created per date, each assigned to a city (editable).
   - **Who:** title and number of travellers.
   - You can also start by copying an existing trip.
4. **Trip home:** hero with countdown and the trip's group, like the people of a group chat: faces and first names, and a tap lists everyone with their role, when they joined and who is editing now. It also says when the view-only link is on, because those people have no name to show. The group's admins add and remove people from the list; for everyone else it is only for looking. Then "Next up", and destination essentials: money in your home currency, plug and voltage, emergency numbers, time difference, which side of the road traffic drives on.
5. **Plan:** day chips labelled with their city. Stops can be a place, a note, the lodging or a transport point, each with an optional slot (meal, coffee, night). Between stops, how to get there: see "Getting around". Also: "X is editing" and comments on stops.
6. **Map & Places:** pins, "my location", clustering, filters and search kept in the URL. Each place records who added it and its source.
7. **Share:** members with roles, and an invite link per role (view or edit) that can be copied or made new (which turns off the old one).
8. **Accept invite:** signed in, a dialog asks whether to join the group: who invited you, how many people, the dates, what you'll be able to do, and that the group sees your name and picture. Opening a link never adds anyone by itself. "Not now" leaves the invite on screen; a view-only link also offers "Just look". Signed out, it depends on the link:
   - **Can edit:** sign in or register first. Until then the page says who sent the link and nothing about the trip, and neither does the server. Whoever can change a trip is somebody the group can see.
   - **View only:** the trip opens straight away (see "Looking without an account").
9. **View-only:** editing controls are hidden. A viewer keeps personal tools (directions, ★ list, location) and can "Copy this trip to my own".

10. **Arrival cards (More):** the trip's countries in arrival order with what each needs and when
    its form opens. A country shows the official link with its domain in view, the person's own
    answers to fill in and copy, a filled-in sample for a Malaysian passport, and the finished
    cards. Wayfare never submits a form: governments offer no way to, and the declaration is the
    traveller's own.
11. **Visas and permits (Home, and the country's page under Arrival cards):** countries of the trip
    that a Malaysian passport needs a visa or permit for, soonest first, with the date to apply by
    and a button to the government's own page. It goes away when the person marks it as done (a line
    on their own checklist) or the visit is over, and isn't shown to someone whose saved passports
    are all from another country. It's a reminder inside the app, not a phone notification.
12. **Weather and season (Home; a line per day in Plan):** one part per place still to come, for the
    dates the trip is there. It names the season with its icon, says when the season is changing (a
    usual start date falls in the stay or within two weeks of it), and always answers "is it the
    rainy season?" (or says which months are wettest, where no season has a name), with storm
    seasons where they apply. Then the live forecast (16 days at most; past the first week it's
    marked a rough guide), and what's usual for the months. The weather there right now is a moving
    picture. A forecast and an average never share a heading. Only Open-Meteo's link is on the card; every source is on its own page (More → About).
    Offline, a saved forecast shows its age and disappears after two days. On a plan day without a
    city, no weather shows.
13. **What to bring (More → Checklist):** above the lists, one list for all places still to come,
    worked out from the same forecast and averages, with the reason for each thing. One tap adds
    what isn't on a list yet to the person's own list. Deleting it there is a "no": this device
    doesn't suggest it again. The card keeps its height while the weather loads, so the lists below
    never move by themselves.
14. **Light and dark (Your trips, Account, More):** light unless the person switches; the choice stays
    on the device. Dark is a plain dark grey with mint for buttons and links.

- **Add place A–D:**
  - **A:** paste a link or type a name.
  - **B:** confirm the match (pick several to save them as branches).
  - **C:** preview with a source badge on every fact, then save.
  - **D:** saved place. Live provider details load when it's opened.

Bottom tabs inside a trip: Home · Map · Places · Plan · More. Outside a trip: Trips · Invites · Account.

## Roles

| Action                                                   | Main admin                       | Other admins | Can edit | Can view      |
| -------------------------------------------------------- | -------------------------------- | ------------ | -------- | ------------- |
| See everything                                           | ✓                                | ✓            | ✓        | ✓             |
| Edit plan, places, checklist, comments                   | ✓                                | ✓            | ✓        | comments only |
| Rename the trip, change its dates                        | ✓                                | ✓            | ✓        | —             |
| Invite links, add and remove people, change who can edit | ✓                                | ✓            | —        | —             |
| Make somebody an admin, dismiss or remove one            | ✓                                | —            | —        | —             |
| Delete the trip                                          | ✓                                | —            | —        | —             |
| Leave the trip                                           | ✓ (while there is another admin) | ✓            | ✓        | ✓             |
| Copy trip to own account                                 | ✓                                | ✓            | ✓        | ✓             |

The main admin is at first whoever made the trip, and `trip.created_by` says who it is now. When
they leave, stop being an admin or delete their account, the admin who has been in the group longest
takes over. A trip always has an admin: the last one can't leave or step down before making somebody
else one. With one admin, the screens simply say "Admin". A trip somebody else runs stays under
"Shared", also for its admins. The role is called `owner` in the code and database.

**Removing somebody** closes the trip to them: their membership goes, their devices drop the copy at
the next check or the next time the list of trips opens, and all of the trip's invite links are
turned off in the same step. They usually still have the link they came with, so leaving it on would
let them walk back in. People already in the group stay; adding somebody new takes a new link. For
the same reason, changing somebody from "can edit" to "can view" turns off the edit link. Leaving by
yourself changes no links. What a person added to the plan stays.

**Shared with the whole trip:**

- plan
- places
- visited marks
- shared checklist
- comments

**Personal to each member:**

- ★ list
- home currency
- walking limit
- address language
- personal checklist
- saved arrival cards, until the person shares one with the trip
- passport and travel details for arrival cards (kept on the device only)
- location (used on the device; saved only when the traveller taps "pin where I am" while
  adding or editing a place, and never sent with a search)

### Looking without an account

A view-only link opens the trip for someone who isn't signed in, on the same screens: home, map,
places and plan. They see the dates, plan, places with their notes, the group's photos and the
name of the admin who sent the link (the main admin's, once that person has left). They don't see who else is on the trip, comments, checklists, arrival cards or
anything deleted, and the server doesn't send it. ★ and the walking limit work, kept on their
device. Money is shown in the currency of the country their device is set to. "Sign in to join" makes
them a member who can view, so they're in the group from then on, and their ★ and walking limit
come along. Wayfare's front page lists the trips opened this way on the device.

Someone who is signed in can look the same way ("Just look" when asked to join): having an account
doesn't mean having to join.

They have no name, so they aren't in the group's list; the list says instead that the link is on.
Turning the link off, or making a new one, closes the trip to them at the next check (every 30
seconds) and takes the copy off their device; only their own stars and walking limit wait there for
a new link. There is no "manage" link: only admins add and remove
people and change access, and the main admin makes somebody an admin from the Share screen.

## Data model (D1)

Sign-in uses `user` (Google `sub`, name, verified email, avatar) and `session` (SHA-256 of the
cookie token, 30-day expiry).

```
trip              id, title, start_date, end_date, travellers, cover_photo_id?, created_by,
                  created_at, updated_at, deleted_at?
trip_destination  id, trip_id, country_code, city, lat, lng, osm_ref?, position
trip_member       trip_id, user_id, role(owner|editor|viewer), joined_at   PK(trip_id,user_id)
invite_link       id, trip_id, role(editor|viewer), token_hash, created_by, created_at, revoked_at?
day               id, trip_id, date, destination_id?, start(lodging|device|transport), label?,
                  ride(transit|drive)?, position
stop              id, day_id, kind(place|note|lodging|transport), place_id?, branch_id?, text?,
                  slot?, time?, notes?, done, travel JSON?, position, updated_at, updated_by
place             id, trip_id, destination_id?, name, alt_name?, category, note?, source_url?,
                  added_by, provider(osm|google|manual), provider_ref?,
                  -- storable facts, each with *_source and fetched_on:
                  lat?, lng?, address?, opening_hours?, website?, phone?, wikidata?,
                  facts_source, fetched_on, coordinates_approximate, updated_at, updated_by
place_branch      id, place_id, name?, lat?, lng?, address?, provider_ref?, ...same fact columns
photo             id, trip_id, place_id?, mime, width, height, bytes BLOB, credit?, licence?,
                  source_url?, uploaded_by, created_at
comment           id, trip_id, stop_id?, place_id?, user_id, body, created_at, deleted_at?
checklist_item    id, trip_id, owner_user_id? (null = shared), label, category?, done, position
arrival_card      id, trip_id, user_id, country_code, traveller, reference?, arrival_date?, mime?,
                  size, shared, created_at   -- the file is in PHOTOS_DB photo_blob, same id
member_pref       trip_id, user_id, starred_place_ids JSON, walk_limit_km, english_addresses
user_pref         user_id, home_currency, rate_overrides JSON
trip_change       trip_id, version INTEGER   -- bumped on every write, for cheap polling
```

Google content (rating, review count, hours and photos from Google) is never stored. Only the
Google `place_id` goes in `provider_ref`, as Google's terms allow.

## Getting around

One line between two stops: the way, the time and one more thing (the lines, why it's suggested, or
when to leave). A tap compares all three ways. Who decides, in this order:

1. **A choice somebody made** (`stop.travel`), for everyone. It holds the two points it was made
   for, so it stops counting when either changes (another order, hotel or branch) and comes back
   when they do. A chosen route is found again in the timetable by its lines, so its time follows
   the day; its lines in words and its minutes are saved too, for a phone without the timetable.
   Timetables sign and spell lines differently, so it's also known by their names. When it isn't
   among the ways found for that time, the line says so and gives no time to leave. A hop from "my location" is never saved, not even on the phone.
2. **This person's walking limit.** Within it, walk.
3. **The day's setting** (`day.ride`), for a rental car or a rail pass. After a change, one tap does
   the same on the other days in that city or in that country. When nothing runs at that hour, the
   line says so, whoever chose public transport.
4. **The suggestion** (`src/lib/travel.ts`): public transport unless it's much slower than a car
   (25 minutes, or 10 where rides are cheap), the wait for a rare bus included. It needn't beat the
   walk by much: past somebody's limit, a metro of two stops still beats a taxi. The limit counts
   inside a route too: with a walk well past it on the way to the station, a car that's no slower
   comes first. When the easiest route doesn't fit between two planned times but another does, it's
   that one. Without a timetable nothing is suggested: the line gives the length of the walk when
   it's only a little too far, and what a car takes. It never falls back to a taxi, which would be
   wrong exactly where the metro is best.

**Times.** Walks are the routing service's. Drives are a range, as that service knows no traffic.
Trains and buses come from Transitous: the day itself in its last week, before that the same weekday
next week (not Christmas or New Year), compared with one three weeks back when next week looks poor,
because timetables end without notice. Those are labelled "a typical Wednesday" and show no clock
times. The day's own timetable stands, however slow it is; only when it has no trains at all does an
earlier one take its place, and then it says so. On the day's own timetable, "leave by" counts the
real departure, so an hourly bus isn't missed. After midnight it's the next day's timetable, and
while a city's time zone is only a guess nothing counts as the day's own. Over a border where the
clocks differ no clock times are shown. A stop without a time is looked up around the last planned
time before it (a note's counts too), or before an early flight by that time, and only that is said. Nothing is ever estimated: where no timetable is known, the
traveller opens the local map app and types the minutes. A pin inside a big building finds no stops,
so it's asked once more with a wider circle.

**Light use.** A day asks for one walk or drive per hop, and for trains only beyond the walking
limit. The other ways are asked for when a hop is opened. Answers stay on the device. An older one
is shown when the service can't be reached, marked as such, and asked for again by itself once.

## Sync

The approach is the one that already works in Saigon, generalised to many trips:

- **Writes:** each change is a small per-row write through the API, applied a second after the
  edit. The last write to reach the server wins per row, so different stops never overwrite
  each other.
- **Polling:** while a trip is open and on screen, the client polls `GET /api/trips/:id/changes?since=<version>` every 5 s and merges the rows it gets back.
- **Presence** ("Mei is editing"): sent with the poll; shown for 30 s after a member's last write.
- **Offline:** writes queue on the device and are sent when the connection is back. Trips you've
  opened are cached for offline reading.

## Place auto-fill (provider interface)

```
interface PlaceProvider {
  resolve(input: { text?: string; url?: string; near?: LatLng }): Promise<Candidate[]>
  details(ref: string): Promise<LiveFacts>      // fetched when opened; not stored for Google
}
```

**Input parsing:**

- **Google links** (`src/server/google-links.ts`): only Google's short-link hosts
  (`maps.app.goo.gl`, `goo.gl`, `share.google`, `g.co`, `g.page`) and the `share.google` step on
  www.google.com are fetched, over https, one redirect at a time (at most 6, no loops), reading
  only each redirect's address, never a page. Reading stops as soon as an address names the
  place. The name comes from `/maps/place/<name>`, `/maps/search/<name>`, the last stop of
  `/maps/dir/`, or `q=` on Maps and Search addresses (never the `share.google` or `/sorry` token,
  nor `place_id:`/`cid:` ids); consent and anti-bot pages are read through their `continue`
  address. App links add the address ("Name, street, city"): the name before the first comma is
  searched first, then the whole text, then a shorter form of the name (kept only within 50 km).
  `!3d…!4d…` (or `!1d…!2d…` for directions, `loc:` and shared points) is an exact pin: results
  are kept within 3 km, else 50 km, and if none, the place at the pin is looked up. `@lat,lng` is
  only the map's centre (results sorted by distance). A link pasted with words around it is read
  as the link, with the words as a fallback name. Another link that redirects into Google is read
  as a Google link.
- **Other URLs:** the server reads `og:title` or `<title>` to suggest a name. Their images are
  not used, because they belong to the poster.
- **Plain text:** searched near the trip city's centre; places in the trip's countries come
  first. Typed coordinates are looked up by location.
- **Nothing found:** the traveller adds it by hand, pre-filled with the name read, and sets the
  pin on a map (`PinPickerMap` in `TripMap.tsx`): tap, drag, "pin the middle", or "pin where I am"
  (only a fresh fix within 50 m; a rougher one only moves the map). A street search near the
  city's centre and a pasted link's location only move the map, never set the pin; a link's map
  centre (not a dropped pin) opens less zoomed in. Double-tap and wheel zoom are off on this map.

**OSM provider (default):**

- Nominatim search with `extratags=1&namedetails=1`, preferring the city's area. Requests from
  the server go one per second per isolate (turns handed out as times, never as a promise shared
  between requests; more than 6 s in line gives up as busy), with an app User-Agent, and only
  when the traveller asks (city search has a Search button; Nominatim forbids search-as-you-type). Results are
  cached in D1 (`geo_cache`) for a week, or a day when empty.
- Refusals: 403/418 → "isn't answering" and a 10-minute pause; 429, 503, 509 and the CDN's 629
  → "busy" and a pause (Retry-After, else a minute). The pause is checked again when a waiting
  request's turn comes. Each refusal is logged with its status.
- Backup: with a `GEOAPIFY_API_KEY` secret (free plan, no card), a refused search goes to
  Geoapify instead. Only its OpenStreetMap results are kept; it is credited "Search by
  Geoapify". Its answers are cached an hour (not at all when empty), so OpenStreetMap is asked
  again soon.
- Image: the Wikidata `P18` image from Wikimedia Commons, with author and licence as the credit.
- Stored facts: name, address, pin, opening hours, website, phone, cuisine/category, Wikidata ID.
  Each fact is marked "OpenStreetMap, fetched <date>", and the page shows "© OpenStreetMap
  contributors".

**Google provider (later):**

- Switched on by the presence of a `GOOGLE_PLACES_KEY` secret; nothing in the UI changes otherwise.
- Stores `place_id` only; details are fetched live when a place is opened and kept only for that
  session.
- Shows Google's attribution and the photo author's credit.
- Calls go through our server, with a per-day counter kept below the free allowance.

**Rules for both:** the traveller always confirms the match, and a category guessed from tags
can be changed.

## Security

- Every `/api/trips/:id/*` handler loads the caller's membership and checks their role.
- Invite tokens are 32 random bytes, stored as SHA-256 hashes; making a new link revokes the old
  one.
- Without a session, only links answer. `/api/invites/<token>` says who sent an edit link, or which
  trip a view-only link opens. `/api/view/<token>/…` is read-only, for view-only links, and lists
  what it shows rather than what it hides. An edit link gets 401 there.
- Photo uploads are capped at 400 KB after resizing, and only image types are accepted.
- Arrival cards are capped at 1.4 MB, and the file type is read from its first bytes. A card
  that isn't yours or shared with a trip you're on answers 404. Files are sent `no-store` and are
  outside the service worker's caches; the offline copy is the app's own and goes on sign-out.
- The link resolver only follows redirects to Google Maps hosts, with a 5 s timeout and no
  cookies.

## Moving from Saigon

"Import a trip" (More) accepts the Saigon app's existing **Back up this device** JSON. It
creates a trip with its places, branches, days, stops and checklist. Every fact the Saigon data
marked as verified keeps its `verifiedOn` date as `fetched_on`.

## Build order

Steps 1–6 are built (branches `scaffold` and `full-app`); step 7 waits for a Google key.

1. **Scaffold:** set up the repo, Pages build, D1 binding and migrations, Google sign-in, empty
   My trips.
2. **Trips:** New trip wizard, trip home, country essentials, home currency.
3. **Plan, Places and Map:** ported from Saigon and working per trip; single-user first.
4. **Sharing:** members, invite links, roles enforced server-side, sync, presence, comments,
   view-only, copy trip.
5. **Auto-fill:** the OSM provider, link parsing and your own photos in D1.
6. **Offline and import:** PWA offline shell, Saigon backup import, packing checklists.
7. **Later:** the Google Places provider, turned on by adding a key.

## Out of scope for now

Email sign-in, emailed invites, an expense split, booking documents, native apps, and Apple
sign-in.

## Daily-limit behaviour

If D1's free daily limit is reached, the API fails until 00:00 UTC. The app keeps working from
what the phone has saved, says "Sync paused until <local time>", and sends queued changes after
the reset. More → About shows how full each database is.
