/** A trip opened with its view-only link, without an account: what the device keeps and shows. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guestLink, guestTripOf, rememberGuestLink } from "@/lib/guest-links";
import { guestMe } from "@/lib/guest-me";
import type { TripStateResponse } from "@/lib/model";
import { tripActions } from "@/lib/trip-actions";
import {
  __resetStoresForTests,
  clearGuestCopy,
  clearTripCopies,
  getTripStore,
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
    expect(await screen.findByText("Join the trip")).toBeInTheDocument();
    expect(screen.queryByText("Photo storage")).toBeNull();
    expect(asked).not.toContain("/api/usage");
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
    clearTripCopies();
    expect(guestLink(TRIP)).toBeNull();
    expect(localStorage.getItem(`wayfare:guest-trip:${TRIP}`)).toBeNull();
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

  it("goes from the trip to the invite, where they can join", async () => {
    rememberGuestLink(TRIP, TOKEN);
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
    const join = await screen.findByRole("button", { name: "Join trip" });
    expect(router.state.location.pathname).toBe(`/join/${TOKEN}`);
    answers[`/api/trips/${TRIP}/state`] = () =>
      reply(
        200,
        shared({
          members: [member("a", "Alex Tester", "owner"), member("u-mei", "Mei", "viewer")],
        }),
      );
    fireEvent.click(join);
    await waitFor(() => expect(guestLink(TRIP)).toBeNull());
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
    expect(lines[0]).toContain("Alex TesterEditing nowOwner");
    expect(lines[1]).toContain("Mei Tan (you)Joined 12 Dec 2026Can edit");
    expect(lines[2]).toMatch(/Sam Lee.*Can view/);
    expect(lines[3]).toContain("Anyone with the view-only link");
    // Only for looking: no controls, and only the owner is sent to where access changes.
    expect(within(group).queryAllByRole("button")).toEqual([]);
    expect(within(group).queryAllByRole("combobox")).toEqual([]);
    expect(screen.queryByRole("link", { name: /Invite people/ })).toBeNull();
    expect(screen.getByText(/Only the owner, Alex Tester, can invite/)).toBeInTheDocument();
  });
});
