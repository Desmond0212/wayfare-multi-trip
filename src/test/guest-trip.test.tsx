/** A trip opened with its view-only link, without an account: what the device keeps and shows. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guestLink, guestTripOf, onGuestLinks, rememberGuestLink } from "@/lib/guest-links";
import { guestMe } from "@/lib/guest-me";
import type { TripStateResponse } from "@/lib/model";
import { tripActions } from "@/lib/trip-actions";
import {
  __resetStoresForTests,
  checkGuestTrips,
  clearGuestCopy,
  clearTripCopies,
  getTripStore,
  guestPrefs,
  guestTrips,
} from "@/lib/trip-store";
import { routeTree } from "@/routeTree.gen";
import { day, destination, member, stop } from "@/test/plan-fixtures";
import { makePlace } from "@/test/places-fixtures";

const TOKEN = "v".repeat(43);
const EDIT_TOKEN = "e".repeat(43);
const TRIP = "trip-1";

function shared(overrides: Partial<TripStateResponse> = {}): TripStateResponse {
  return {
    version: 4,
    trip: {
      id: TRIP,
      title: "Tokyo in spring",
      startDate: "2027-03-12",
      endDate: "2027-03-13",
      travellers: 2,
      currency: null,
      currencies: {},
      version: 4,
      updatedAt: 0,
      updatedBy: null,
    },
    myRole: "viewer",
    members: [member("owner", "Alex Tester", "owner")],
    rows: {
      destination: [destination("dest-1", "JP", "Tokyo")],
      day: [day("d1", 1, { date: "2027-03-12" })],
      stop: [stop("s1", "d1", 1, { placeId: "p1", notes: "Ask for the counter" })],
      place: [makePlace({ id: "p1", name: "Ramen Street", addedBy: null })],
    },
    ...overrides,
  };
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** What the server says to someone signed out; tests change it as they go. */
let answers: Record<string, () => Response>;
let asked: string[];

beforeEach(() => {
  window.localStorage.clear();
  __resetStoresForTests();
  asked = [];
  answers = {
    "/api/me": () => reply(401, { error: "signed-out" }),
    "/api/auth/options": () => reply(200, { google: true, dev: false }),
    [`/api/invites/${TOKEN}`]: () => reply(200, { role: "viewer", tripId: TRIP }),
    [`/api/invites/${EDIT_TOKEN}`]: () =>
      reply(200, { role: "editor", inviterName: "Alex Tester" }),
    [`/api/view/${TOKEN}/state`]: () => reply(200, shared()),
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input instanceof Request ? input.url : input), "https://w.test");
      asked.push(url.host === "w.test" ? url.pathname : url.host);
      const answer = answers[url.pathname];
      if (!answer) throw new TypeError("Failed to fetch");
      return answer();
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

/** The app itself at an address, without the html page around it. */
function open(path: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const root = createRootRouteWithContext<{ queryClient: QueryClient }>()({});
  // The real routes, under a root that doesn't draw <html> into the test's page.
  const children = Object.values(
    routeTree.children as unknown as Record<string, { update: (o: object) => object }>,
  );
  for (const child of children) child.update({ getParentRoute: () => root });
  const router = createRouter({
    routeTree: root.addChildren(children as never) as never,
    context: { queryClient } as never,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>,
  );
  return router;
}

describe("opening a link without an account", () => {
  it("goes straight to the trip with a view-only link", async () => {
    const router = open(`/join/${TOKEN}`);
    expect(await screen.findByRole("heading", { name: "Tokyo in spring" })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/trips/${TRIP}`);
    expect(screen.getByText("View only · shared by Alex Tester")).toBeInTheDocument();
    // Signing in comes back to the invite, where they can join.
    const signIn = screen.getByRole("link", { name: "Sign in to join" });
    expect(decodeURIComponent(signIn.getAttribute("href")!)).toContain(`/join/${TOKEN}`);
    // Nothing that belongs to the group, and no way to its screens.
    expect(screen.queryByRole("button", { name: /People on this trip/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /Trip settings|Share trip/ })).toBeNull();
    expect(asked.filter((path) => path.startsWith("/api/trips"))).toEqual([]);
  });

  it("asks for an account before showing anything with an edit link", async () => {
    open(`/join/${EDIT_TOKEN}`);
    expect(
      await screen.findByText("Alex Tester invited you to plan a trip together"),
    ).toBeInTheDocument();
    const signIn = screen.getByRole("link", { name: "Sign in or register" });
    expect(decodeURIComponent(signIn.getAttribute("href")!)).toContain(`/join/${EDIT_TOKEN}`);
    expect(asked.filter((path) => path.includes("/state"))).toEqual([]);
    expect(guestTripOf(EDIT_TOKEN)).toBeNull();
  });

  it("explains a link that no longer works", async () => {
    answers[`/api/invites/${TOKEN}`] = () => reply(404, { error: "invite-not-found" });
    open(`/join/${TOKEN}`);
    expect(await screen.findByText("This link doesn't work")).toBeInTheDocument();
  });

  it("sends someone without a link to sign in, as before", async () => {
    const router = open(`/trips/${TRIP}/plan`);
    await waitFor(() => expect(router.state.location.pathname).toBe("/signin"));
    expect(router.state.location.search).toEqual({ returnTo: `/trips/${TRIP}/plan` });
  });

  it("shows the plan without comments, and keeps the group's screens closed", async () => {
    rememberGuestLink(TRIP, TOKEN);
    const router = open(`/trips/${TRIP}/plan`);
    expect(await screen.findByText("Ask for the counter")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /comment/i })).toBeNull();
    for (const screenName of ["share", "checklist", "arrival", "settings"]) {
      await router.navigate({ to: `/trips/${TRIP}/${screenName}` as string });
      expect(await screen.findByText("This part is for the group")).toBeInTheDocument();
    }
    await router.navigate({ to: `/trips/${TRIP}/more` as string });
    expect(await screen.findByRole("heading", { name: "Join the group" })).toBeInTheDocument();
    expect(screen.queryByText("Photo storage")).toBeNull();
    expect(asked).not.toContain("/api/usage");
  });

  it("shows a place with its photo from the link, and no comments", async () => {
    const photo = { placeId: "p1", width: 1, height: 1, size: 1, mime: "image/webp" };
    const base = { version: 1, deleted: false, updatedAt: 0, updatedBy: null, uploadedBy: null };
    const { rows } = shared();
    answers[`/api/view/${TOKEN}/state`] = () =>
      reply(200, shared({ rows: { ...rows, photo: [{ id: "ph1", ...base, ...photo }] } }));
    rememberGuestLink(TRIP, TOKEN);
    open(`/trips/${TRIP}/places?place=p1`);
    expect((await screen.findAllByText("Ramen Street")).length).toBeGreaterThan(0);
    await waitFor(() => {
      const sources = [...document.querySelectorAll("img")].map((img) => img.getAttribute("src"));
      expect(sources).toContain(`/api/view/${TOKEN}/photos/ph1`);
      expect(sources.filter((src) => src?.startsWith("/api/photos"))).toEqual([]);
    });
    expect(document.body.textContent).not.toMatch(/comment/i);
  });

  it("offers the trip again on the sign-in page, and when Wayfare can't be reached", async () => {
    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    const router = open("/");
    const back = await screen.findByRole("link", { name: "Tokyo in spring" });
    expect(router.state.location.pathname).toBe("/signin");
    fireEvent.click(back);
    expect(await screen.findByText("View only · shared by Alex Tester")).toBeInTheDocument();
    cleanup();
    __resetStoresForTests();
    answers = {};
    open("/");
    // It asks a few times first.
    expect(
      await screen.findByText("Can't reach Wayfare", {}, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tokyo in spring" })).toBeInTheDocument();
  });

  it("doesn't offer a trip that was removed from the device, or whose link is off", async () => {
    rememberGuestLink(TRIP, TOKEN);
    const router = open(`/trips/${TRIP}/more`);
    fireEvent.click(await screen.findByRole("button", { name: "Remove from this device" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/signin"));
    await waitFor(() => expect(guestLink(TRIP)).toBeNull());
    await waitFor(() => expect(screen.queryByRole("link", { name: "Tokyo in spring" })).toBeNull());
    cleanup();

    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    __resetStoresForTests();
    answers[`/api/view/${TOKEN}/state`] = () => reply(404, { error: "invite-not-found" });
    open("/signin");
    await waitFor(() => expect(asked.at(-1)).toBe(`/api/view/${TOKEN}/state`));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Tokyo in spring" })).toBeNull());
    expect(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)).toBeNull();
  });

  it("opens offline once it has been opened before", async () => {
    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    __resetStoresForTests();
    answers = {};
    open(`/join/${TOKEN}`);
    expect(await screen.findByRole("heading", { name: "Tokyo in spring" })).toBeInTheDocument();
  });

  it("closes the trip when the link is turned off, and keeps no copy", async () => {
    rememberGuestLink(TRIP, TOKEN);
    open(`/trips/${TRIP}`);
    expect(await screen.findByRole("heading", { name: "Tokyo in spring" })).toBeInTheDocument();
    answers[`/api/view/${TOKEN}/state`] = () => reply(404, { error: "invite-not-found" });
    await getTripStore(TRIP, TOKEN).poll();
    expect(await screen.findByText("This link doesn't work anymore")).toBeInTheDocument();
    expect(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)).toBeNull();
  });
});

describe("a guest's copy of the trip", () => {
  it("keeps stars and the walking limit on the device, and sends nothing", async () => {
    const store = getTripStore(TRIP, TOKEN);
    await store.poll();
    const actions = tripActions(TRIP, store);
    actions.toggleStar("p1");
    actions.setWalkLimit(2);
    actions.addComment({ placeId: "p1" }, "Hello");
    actions.updatePlace("p1", { name: "Changed" });
    expect(store.__pendingOps()).toEqual([]);
    expect(store.getSnapshot().places[0]!.name).toBe("Ramen Street");
    expect(store.getSnapshot().comments).toEqual([]);

    // The next answer from the server doesn't undo what's kept here.
    answers[`/api/view/${TOKEN}/state`] = () => reply(200, shared({ version: 5 }));
    await store.poll();
    expect(store.getSnapshot().prefs).toEqual({ starred: ["p1"], walkLimitKm: 2 });
    expect(new Set(asked)).toEqual(new Set([`/api/view/${TOKEN}/state`]));
  });

  it("keeps the copy of a newer link when an older one stops working", async () => {
    const NEWER = "n".repeat(43);
    rememberGuestLink(TRIP, TOKEN);
    const older = getTripStore(TRIP, TOKEN);
    await older.poll();
    // Another tab opens the link that replaced it.
    rememberGuestLink(TRIP, NEWER);
    answers[`/api/view/${TOKEN}/state`] = () => reply(404, { error: "invite-not-found" });
    await older.poll();
    expect(older.getSnapshot().status).toBe("gone");
    expect(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)).not.toBeNull();
    expect(guestLink(TRIP)).toBe(NEWER);
  });

  it("goes when the link is turned off, but what they starred waits for a new one", async () => {
    const NEWER = "n".repeat(43);
    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    tripActions(TRIP, getTripStore(TRIP, TOKEN)).toggleStar("p1");
    // Opened again later, on the sign-in page: it asks whether its trips are still shared.
    __resetStoresForTests();
    answers[`/api/view/${TOKEN}/state`] = () => reply(404, { error: "invite-not-found" });
    await checkGuestTrips();
    expect(guestTrips()).toEqual([]);
    expect(JSON.parse(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)!)).toEqual({
      prefs: { starred: ["p1"], walkLimitKm: 1.2 },
    });
    // Signing in loads the page again. Joining takes them along, and so does a new link.
    __resetStoresForTests();
    expect(guestPrefs(TRIP)).toEqual({ starred: ["p1"] });
    rememberGuestLink(TRIP, NEWER);
    answers[`/api/view/${NEWER}/state`] = () => reply(200, shared());
    const store = getTripStore(TRIP, NEWER);
    await store.poll();
    expect(store.getSnapshot().trip?.title).toBe("Tokyo in spring");
    expect(store.getSnapshot().prefs.starred).toEqual(["p1"]);
  });

  it("leaves nothing behind when the link is turned off and nothing was starred", async () => {
    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    answers[`/api/view/${TOKEN}/state`] = () => reply(404, { error: "invite-not-found" });
    await checkGuestTrips();
    expect(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)).toBeNull();
  });

  it("keeps the stars another window has saved since", async () => {
    rememberGuestLink(TRIP, TOKEN);
    const here = getTripStore(TRIP, TOKEN);
    await here.poll();
    __resetStoresForTests();
    const there = getTripStore(TRIP, TOKEN);
    tripActions(TRIP, there).toggleStar("p1");
    answers[`/api/view/${TOKEN}/state`] = () => reply(500, { error: "server-error" });
    await here.poll();
    expect(here.getSnapshot().prefs.starred).toEqual(["p1"]);
    answers[`/api/view/${TOKEN}/state`] = () => reply(200, shared());
    await here.poll();
    expect(here.getSnapshot().prefs.starred).toEqual(["p1"]);
    __resetStoresForTests();
    expect(getTripStore(TRIP, TOKEN).getSnapshot().prefs.starred).toEqual(["p1"]);
  });

  it("keeps a star the device has no room to save", async () => {
    const store = getTripStore(TRIP, TOKEN);
    await store.poll();
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    tripActions(TRIP, store).toggleStar("p1");
    await store.poll();
    full.mockRestore();
    expect(store.getSnapshot().prefs.starred).toEqual(["p1"]);
  });

  it("goes once the server says this person is on the trip", async () => {
    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    answers[`/api/trips/${TRIP}/state`] = () => reply(500, { error: "server-error" });
    await getTripStore(TRIP).poll();
    expect(guestLink(TRIP)).toBe(TOKEN);
    answers[`/api/trips/${TRIP}/state`] = () => reply(200, shared());
    await getTripStore(TRIP).poll();
    expect(guestLink(TRIP)).toBeNull();
    expect(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)).toBeNull();
    expect(localStorage.getItem(`wayfare:trip:${TRIP}`)).not.toBeNull();
  });

  it("forgets what the group has taken out", async () => {
    const store = getTripStore(TRIP, TOKEN);
    await store.poll();
    answers[`/api/view/${TOKEN}/state`] = () =>
      reply(200, shared({ version: 5, rows: { day: [day("d1", 1)] } }));
    await store.poll();
    expect(store.getSnapshot().places).toEqual([]);
    expect(store.getSnapshot().days).toHaveLength(1);
  });

  it("loads photos with the link", async () => {
    const photo = { placeId: "p1", width: 1, height: 1, size: 1, mime: "image/webp" };
    const base = { version: 1, deleted: false, updatedAt: 0, updatedBy: null, uploadedBy: null };
    answers[`/api/view/${TOKEN}/state`] = () =>
      reply(200, shared({ rows: { photo: [{ id: "ph1", ...base, ...photo }] } }));
    const store = getTripStore(TRIP, TOKEN);
    await store.poll();
    expect(store.getSnapshot().photos[0]!.url).toBe(`/api/view/${TOKEN}/photos/ph1`);
  });

  it("never opens, or touches, the copy a member left on the same device", async () => {
    const theirs = JSON.stringify({
      version: 9,
      trip: { ...shared().trip, title: "The member's own copy" },
      myRole: "owner",
      members: [],
      prefs: { starred: [], walkLimitKm: 1.2 },
      rows: {},
      pending: [{ op: "trip", fields: { title: "Not sent yet" } }],
      lastSyncedAt: 1,
    });
    localStorage.setItem(`wayfare:trip:${TRIP}`, theirs);
    const store = getTripStore(TRIP, TOKEN);
    expect(store.getSnapshot().loaded).toBe(false);
    await store.poll();
    expect(store.getSnapshot().trip?.title).toBe("Tokyo in spring");
    clearGuestCopy(TRIP);
    expect(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)).toBeNull();
    expect(localStorage.getItem(`wayfare:trip:${TRIP}`)).toBe(theirs);
  });

  it("goes with everything else when someone signs out", async () => {
    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    const told = vi.fn(() => guestTrips());
    const stopTelling = onGuestLinks(told);
    clearTripCopies();
    stopTelling();
    expect(guestLink(TRIP)).toBeNull();
    expect(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)).toBeNull();
    // The sign-in page lists these trips, and offers to clear the device right below them.
    expect(told).toHaveLastReturnedWith([]);
  });

  it("shows money in the currency of the device's country", () => {
    const language = vi.spyOn(navigator, "language", "get");
    language.mockReturnValue("en-MY");
    expect(guestMe().prefs.homeCurrency).toBe("MYR");
    language.mockReturnValue("en");
    expect(guestMe().prefs.homeCurrency).toBe("USD");
    language.mockRestore();
  });
});

describe("signing in after looking without an account", () => {
  const me = {
    user: { id: "u-mei", name: "Mei", email: null, avatarUrl: null, provider: "google" },
    prefs: { homeCurrency: "MYR" },
  };

  it("goes on showing the trip, and joins from there after asking, stars and all", async () => {
    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    tripActions(TRIP, getTripStore(TRIP, TOKEN)).toggleStar("p1");
    const sent: unknown[] = [];
    const prefs = { starred: ["p0"], walkLimitKm: 2 };
    answers[`/api/trips/${TRIP}/prefs`] = () => {
      sent.push(JSON.parse(String(vi.mocked(fetch).mock.calls.at(-1)![1]!.body)));
      return reply(200, { prefs });
    };
    answers["/api/me"] = () => reply(200, me);
    answers[`/api/trips/${TRIP}/state`] = () => reply(404, { error: "trip-not-found" });
    answers[`/api/invites/${TOKEN}`] = () =>
      reply(200, {
        tripId: TRIP,
        title: "Tokyo in spring",
        startDate: null,
        endDate: null,
        role: "viewer",
        inviterName: "Alex Tester",
        inviterAvatarUrl: null,
        memberCount: 1,
        placeCount: 1,
        dayCount: 1,
        countries: ["JP"],
        myRole: null,
      });
    answers[`/api/invites/${TOKEN}/accept`] = () => reply(200, { tripId: TRIP, role: "viewer" });
    const router = open(`/trips/${TRIP}`);
    // Signed in but not in the group: the link goes on working as it did.
    expect(await screen.findByRole("heading", { name: "Tokyo in spring" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /People on this trip/ })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Join the group" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Join “Tokyo in spring”?" });
    const join = within(dialog).getByRole("button", { name: "Join group" });
    expect(router.state.location.pathname).toBe(`/join/${TOKEN}`);
    answers[`/api/trips/${TRIP}/state`] = () =>
      reply(
        200,
        shared({
          members: [member("a", "Alex Tester", "owner"), member("u-mei", "Mei", "viewer")],
          prefs,
        }),
      );
    fireEvent.click(join);
    await waitFor(() => expect(guestLink(TRIP)).toBeNull());
    expect(await screen.findByRole("button", { name: /People on this trip/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/trips/${TRIP}`);
    // Added to what they had from being in the group before; the walking limit wasn't touched.
    expect(sent).toEqual([{ starred: ["p0", "p1"] }]);
  });

  it("becomes the member's trip when they join in another tab", async () => {
    rememberGuestLink(TRIP, TOKEN);
    answers["/api/me"] = () => reply(200, me);
    answers[`/api/trips/${TRIP}/state`] = () => reply(404, { error: "trip-not-found" });
    open(`/trips/${TRIP}`);
    expect(await screen.findByRole("link", { name: "Join the group" })).toBeInTheDocument();
    // The other tab joined, and dropped the link both of them used.
    answers[`/api/trips/${TRIP}/state`] = () => reply(200, shared());
    localStorage.removeItem("wayfare:guest-links");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(await screen.findByRole("button", { name: /People on this trip/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Join the group" })).toBeNull();
  });

  it("lists a trip they only looked at under Shared, in place of the empty message", async () => {
    answers["/api/me"] = () => reply(200, me);
    answers["/api/trips"] = () => reply(200, { trips: [] });
    open("/?tab=shared");
    expect(await screen.findByText("Nothing shared with you yet")).toBeInTheDocument();
    cleanup();
    rememberGuestLink(TRIP, TOKEN);
    await getTripStore(TRIP, TOKEN).poll();
    open("/?tab=shared");
    expect(await screen.findByRole("link", { name: "Tokyo in spring" })).toBeInTheDocument();
    expect(screen.queryByText("Nothing shared with you yet")).toBeNull();
  });

  it("forgets a trip they were removed from when only the list of trips is opened", async () => {
    answers["/api/me"] = () => reply(200, me);
    answers[`/api/trips/${TRIP}/state`] = () => reply(200, shared());
    await getTripStore(TRIP).poll();
    __resetStoresForTests();
    answers[`/api/trips/${TRIP}/state`] = () => reply(404, { error: "trip-not-found" });
    answers["/api/trips"] = () => reply(200, { trips: [] });
    open("/");
    expect(await screen.findByText("No trips yet")).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem(`wayfare:trip:${TRIP}`)).toBeNull());
  });

  it("tells somebody who was removed, and shows nothing of the trip", async () => {
    answers["/api/me"] = () => reply(200, me);
    answers[`/api/trips/${TRIP}/state`] = () => reply(200, shared());
    open(`/trips/${TRIP}`);
    expect(await screen.findByRole("heading", { name: "Tokyo in spring" })).toBeInTheDocument();
    answers[`/api/trips/${TRIP}/state`] = () => reply(404, { error: "trip-not-found" });
    await getTripStore(TRIP).poll();
    expect(await screen.findByText("This trip isn't available")).toBeInTheDocument();
    expect(screen.getByText(/an admin of the group removed you/)).toBeInTheDocument();
    expect(screen.queryByText("Tokyo in spring")).toBeNull();
    expect(localStorage.getItem(`wayfare:trip:${TRIP}`)).toBeNull();
  });
});

describe("the group on the trip's home", () => {
  it("names the people, and lists them with what they can do", async () => {
    answers["/api/me"] = () =>
      reply(200, {
        user: { id: "u-mei", name: "Mei Tan", email: null, avatarUrl: null, provider: "google" },
        prefs: { homeCurrency: "MYR" },
      });
    answers[`/api/trips/${TRIP}/state`] = () =>
      reply(
        200,
        shared({
          myRole: "editor",
          viewLinkOn: true,
          members: [
            { ...member("u-mei", "Mei Tan", "editor"), joinedAt: Date.UTC(2026, 11, 12, 12) },
            member("u-sam", "Sam Lee", "viewer"),
            member("u-alex", "Alex Tester", "owner", Date.now()),
          ],
        }),
      );
    open(`/trips/${TRIP}`);
    fireEvent.click(
      await screen.findByRole("button", { name: "People on this trip: Sam, Alex and you" }),
    );
    const group = await screen.findByRole("list", { name: "People on this trip" });
    const lines = within(group)
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(lines[0]).toContain("Alex TesterEditing nowAdmin");
    expect(lines[1]).toContain("Mei Tan (you)Joined 12 Dec 2026Can edit");
    expect(lines[2]).toMatch(/Sam Lee.*Can view/);
    expect(lines[3]).toContain("Anyone with the view-only link");
    // Only for looking: no controls, and only the admin is sent to where access changes.
    expect(within(group).queryAllByRole("button")).toEqual([]);
    expect(within(group).queryAllByRole("combobox")).toEqual([]);
    expect(screen.queryByRole("link", { name: /Add people|Change what people/ })).toBeNull();
    expect(screen.getByText(/Only the group's admin, Alex Tester, can add/)).toBeInTheDocument();
  });

  describe("with several admins", () => {
    const people = [
      { ...member("u-alex", "Alex Tester", "owner"), mainAdmin: true },
      member("u-mei", "Mei", "owner"),
      member("u-sam", "Sam Lee", "editor"),
    ];
    const openAs = (id: string, path: string) => {
      answers["/api/me"] = () =>
        reply(200, {
          ...me,
          user: { ...me.user, id, name: id === "u-mei" ? "Mei" : "Alex Tester" },
        });
      answers[`/api/trips/${TRIP}/state`] = () =>
        reply(200, shared({ myRole: "owner", members: people }));
      return open(`/trips/${TRIP}${path}`);
    };
    const me = {
      user: { id: "u-mei", name: "Mei", email: null, avatarUrl: null, provider: "google" },
      prefs: { homeCurrency: "MYR" },
    };

    it("lets each of them add and remove people, but not the other admins", async () => {
      openAs("u-mei", "");
      fireEvent.click(
        await screen.findByRole("button", { name: "People on this trip: Alex, Sam and you" }),
      );
      const group = await screen.findByRole("list", { name: "People on this trip" });
      const lines = within(group)
        .getAllByRole("listitem")
        .map((li) => li.textContent);
      expect(lines[0]).toContain("Add people");
      expect(lines[1]).toMatch(/Alex Tester.*Main admin/);
      expect(lines[2]).toMatch(/Mei \(you\).*Admin/);
      expect(within(group).getByRole("button", { name: "Remove Sam Lee" })).toBeInTheDocument();
      expect(within(group).getAllByRole("button")).toHaveLength(1);
    });

    it("lets the main one remove the others too", async () => {
      openAs("u-alex", "");
      fireEvent.click(
        await screen.findByRole("button", { name: "People on this trip: Mei, Sam and you" }),
      );
      expect(await screen.findByRole("button", { name: "Remove Mei" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Remove Sam Lee" })).toBeInTheDocument();
    });

    it("leaves deleting the trip to the main one, and lets both leave", async () => {
      openAs("u-mei", "/more");
      fireEvent.click(await screen.findByRole("button", { name: "Leave trip" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Leave this trip?" });
      expect(dialog).not.toHaveTextContent("main admin");
      expect(screen.queryByRole("button", { name: "Delete trip" })).toBeNull();
      cleanup();
      __resetStoresForTests();
      openAs("u-alex", "/more");
      expect(await screen.findByRole("button", { name: "Delete trip" })).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Leave trip" }));
      expect(await screen.findByRole("alertdialog")).toHaveTextContent(
        "Mei becomes the main admin.",
      );
    });

    it("keeps a lone admin from leaving, and says how", async () => {
      people.splice(1, 1);
      openAs("u-alex", "/more");
      expect(await screen.findByRole("button", { name: "Delete trip" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Leave trip" })).toBeNull();
      expect(screen.getByText(/make someone an admin under Share, then leave/)).toBeInTheDocument();
    });

    it("doesn't ask somebody who is alone on a trip to make someone else an admin", async () => {
      people.splice(1, 2);
      openAs("u-alex", "/more");
      expect(await screen.findByRole("button", { name: "Delete trip" })).toBeInTheDocument();
      expect(screen.queryByText(/make someone an admin/)).toBeNull();
    });
  });

  it("lets the admin add people and remove them", async () => {
    answers["/api/me"] = () =>
      reply(200, {
        user: { id: "u-alex", name: "Alex Tester", email: null, avatarUrl: null, provider: "dev" },
        prefs: { homeCurrency: "MYR" },
      });
    const people = [member("u-alex", "Alex Tester", "owner"), member("u-sam", "Sam Lee", "editor")];
    answers[`/api/trips/${TRIP}/state`] = () =>
      reply(200, shared({ myRole: "owner", members: people }));
    const router = open(`/trips/${TRIP}`);
    fireEvent.click(
      await screen.findByRole("button", { name: "People on this trip: Sam and you" }),
    );
    // Nobody can remove the admin, not even themselves.
    expect(await screen.findByRole("button", { name: "Remove Sam Lee" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove Alex Tester" })).toBeNull();

    answers[`/api/trips/${TRIP}/members/u-sam`] = () => reply(200, { linksOff: ["editor"] });
    fireEvent.click(screen.getByRole("button", { name: "Remove Sam Lee" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Remove Sam Lee from the group?",
    });
    answers[`/api/trips/${TRIP}/state`] = () =>
      reply(200, shared({ version: 5, myRole: "owner", members: people.slice(0, 1) }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(asked).toContain(`/api/trips/${TRIP}/members/u-sam`));
    await waitFor(() => expect(screen.queryByText("Sam Lee")).toBeNull());

    fireEvent.click(screen.getByRole("link", { name: /Add people/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/trips/${TRIP}/share`));
    expect(router.state.location.hash).toBe("share-links");
  });
});
