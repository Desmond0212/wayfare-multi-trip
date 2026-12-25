import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countdown, nextUp } from "@/components/home/home-utils";
import { TripProvider, useTrip } from "@/components/trip/TripContext";
import { Route as HomeRoute } from "@/routes/trips.$tripId.index";
import { day, destination, member, renderInTrip, snapshot, stop } from "@/test/plan-fixtures";

const Home = HomeRoute.options.component!;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ result: "success", rates: { SGD: 1, JPY: 112.5 } })),
    ),
  );
});

async function renderHome(extra: Parameters<typeof snapshot>[0] = {}) {
  const { element, value } = renderInTrip(() => <Home />, snapshot(extra), {
    path: "/trips/$tripId/",
    initial: "/trips/trip-1/",
  });
  render(element);
  await screen.findByRole("heading", { name: "Japan in spring" });
  // Wrapped: the fake actions answer to any name, so a bare one looks like a promise.
  return { actions: value.actions };
}

describe("countdown", () => {
  it("counts down, then counts days, then ends", () => {
    expect(countdown("2027-03-12", "2027-03-19", "2026-12-20")).toBe("82 days to go");
    expect(countdown("2027-03-12", "2027-03-19", "2027-03-11")).toBe("Tomorrow");
    expect(countdown("2027-03-12", "2027-03-19", "2027-03-13")).toBe("Day 2 of 8");
    expect(countdown("2027-03-12", "2027-03-19", "2027-03-20")).toBe("Trip ended");
    expect(countdown(null, null, "2027-03-20")).toBeNull();
  });
});

describe("nextUp", () => {
  it("finds the first open stop from today on", () => {
    const days = [day("d1", 0, { date: "2027-03-12" }), day("d2", 1, { date: "2027-03-13" })];
    const stops = [
      stop("a", "d1", 0, { text: "x" }),
      stop("b", "d2", 0, { done: true }),
      stop("c", "d2", 1),
    ];
    expect(nextUp(days, stops, "2027-03-01")?.stop.id).toBe("a");
    expect(nextUp(days, stops, "2027-03-13")?.stop.id).toBe("c");
    expect(nextUp(days, stops, "2027-03-20")).toBeNull();
  });
});

describe("Trip home", () => {
  it("shows the essentials for each country with tap-to-call numbers and sources", async () => {
    await renderHome();
    const japan = await screen.findByRole("region", { name: "Japan essentials" });
    expect(japan).toHaveTextContent("Drives on the left");
    const call = screen
      .getAllByRole("link")
      .find((a) => a.getAttribute("href")?.startsWith("tel:"));
    expect(call).toBeDefined();
    expect(japan).toHaveTextContent("Double-check before you go");
    expect(await screen.findByText(/1 SGD ≈ 113 JPY/)).toBeInTheDocument();
  });

  it("says so, rather than guessing, for a country without data", async () => {
    await renderHome({ destinations: [destination("dest-x", "AQ", null)] });
    expect(screen.getByText(/Wayfare doesn't have essentials for .+ yet/)).toBeInTheDocument();
  });

  it("shows viewers who to ask and offers a copy", async () => {
    await renderHome({
      canEdit: false,
      myRole: "viewer",
      members: [member("own", "Ana", "owner"), member("me", "Desmond", "viewer")],
    });
    expect(screen.getByText("View only · ask Ana for edit access")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /copy this trip to my own/i })).toBeInTheDocument();
  });

  it("hides the viewer banner from editors", async () => {
    await renderHome();
    expect(screen.queryByText(/View only/)).not.toBeInTheDocument();
  });
});

describe("visa and permit reminders", () => {
  const korea = {
    destinations: [destination("dest-1", "KR", "Seoul"), destination("dest-2", "JP", "Tokyo")],
    days: [
      day("d1", 0, { date: "2027-03-12" }),
      day("d2", 1, { date: "2027-03-15", destinationId: "dest-2" }),
    ],
  };
  const line = (fields: object) => [
    { id: "c1", ownerUserId: "me", label: "K-ETA for South Korea", done: false, ...fields },
  ];
  const reminder = () => screen.queryByRole("region", { name: "Before you go" });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-01-05T10:00:00") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("says when to apply for K-ETA and links to Korea's own site", async () => {
    await renderHome(korea);
    const card = within(await screen.findByRole("region", { name: "Before you go" }));
    expect(card.getByText(/South Korea: K-ETA/)).toBeInTheDocument();
    expect(card.getByText("Apply by Mon, 8 Feb 2027")).toBeInTheDocument();
    expect(card.getByRole("link", { name: /Apply for a K-ETA/ })).toHaveAttribute(
      "href",
      "https://www.k-eta.go.kr/portal/newapply/index.do",
    );
    expect(card.getByRole("link", { name: /who needs it for South Korea/ })).toHaveAttribute(
      "href",
      expect.stringContaining("/trips/trip-1/arrival?country=KR"),
    );
    expect(card.getAllByRole("listitem")).toHaveLength(1);
  });

  it("puts the one to apply for soonest on top, even before it has a day", async () => {
    vi.setSystemTime(new Date("2026-12-01T10:00:00"));
    await renderHome({
      destinations: [destination("dest-1", "KR", "Seoul"), destination("dest-3", "US", null)],
      days: [day("d1", 0, { date: "2027-03-12" })],
    });
    const items = within(await screen.findByRole("region", { name: "Before you go" }))
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(items[0]).toMatch(
      /United States.*Apply by Wed, 9 Dec 2026\. Counted from the start of your trip/,
    );
    expect(items[0]).toMatch(/only step 1/);
    expect(items[1]).toMatch(/South Korea/);
  });

  it("points at the visa on arrival when it's too late to apply first", async () => {
    vi.setSystemTime(new Date("2027-03-08T10:00:00"));
    await renderHome({
      destinations: [destination("dest-1", "NP", "Kathmandu")],
      days: [day("d1", 0, { date: "2027-03-12" })],
    });
    expect(await screen.findByText("Get it when you arrive on Fri, 12 Mar 2027")).toBeVisible();
    expect(screen.getByRole("link", { name: /Kathmandu airport/ })).toHaveAttribute(
      "href",
      "https://nepaliport-new.immigration.gov.np/on-arrival/IO01",
    );
  });

  it("doesn't offer to apply while it's too soon or too late", async () => {
    const india = {
      destinations: [destination("dest-1", "IN", "Delhi")],
      days: [day("d1", 0, { date: "2027-03-12" })],
    };
    vi.setSystemTime(new Date("2027-03-09T10:00:00"));
    await renderHome(india);
    expect(await screen.findByText(/^Too late for the e-visa/)).toBeVisible();
    expect(screen.queryByRole("link", { name: /^Apply for/ })).toBeNull();
    cleanup();
    vi.setSystemTime(new Date("2026-10-01T10:00:00"));
    await renderHome(india);
    expect(await screen.findByText(/^Applications open/)).toBeVisible();
    expect(screen.queryByRole("link", { name: /^Apply for/ })).toBeNull();
    expect(screen.getByRole("link", { name: /See the official page for India/ })).toBeVisible();
  });

  it("hurries once the apply-by day has passed", async () => {
    vi.setSystemTime(new Date("2027-03-01T10:00:00"));
    await renderHome(korea);
    expect(await screen.findByText("Apply now: you arrive on Fri, 12 Mar 2027")).toBeVisible();
  });

  it("goes once it's marked as done", async () => {
    const { actions } = await renderHome(korea);
    fireEvent.click(
      await screen.findByRole("button", { name: "Mark as done: K-ETA for South Korea" }),
    );
    expect(actions.addChecklistItem).toHaveBeenCalledWith("K-ETA for South Korea", {
      personal: true,
      category: "Documents",
      done: true,
    });
    cleanup();
    await renderHome({ ...korea, checklist: line({ done: true }) as never });
    expect(reminder()).toBeNull();
  });

  it("counts a double tap once", async () => {
    const { actions } = await renderHome({
      ...korea,
      destinations: [destination("dest-1", "KR", "Seoul"), destination("dest-2", "GB", "London")],
    });
    const [first, second] = await screen.findAllByRole("button", { name: /^Mark as done/ });
    fireEvent.click(first!);
    fireEvent.click(second!);
    expect(actions.addChecklistItem).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2027-01-05T10:00:02"));
    fireEvent.click(second!);
    expect(actions.addChecklistItem).toHaveBeenCalledTimes(2);
  });

  it("keeps the keyboard's place after the button goes", async () => {
    await renderHome(korea);
    const button = await screen.findByRole("button", { name: /^Mark as done/ });
    button.focus();
    fireEvent.click(button);
    expect(screen.getByRole("heading", { name: "Before you go" })).toHaveFocus();
  });

  it("tells a screen reader when the last one is done", async () => {
    function Ticking() {
      const context = useTrip();
      const [checklist, setChecklist] = useState(context.trip.checklist);
      const actions = {
        ...context.actions,
        addChecklistItem: (label: string, { done }: { done?: boolean }) => {
          setChecklist([{ id: "new", ownerUserId: "me", label, done } as never]);
          return "new";
        },
      } as unknown as typeof context.actions;
      return (
        <TripProvider value={{ ...context, actions, trip: { ...context.trip, checklist } }}>
          <Home />
        </TripProvider>
      );
    }
    const { element } = renderInTrip(() => <Ticking />, snapshot(korea), {
      path: "/trips/$tripId/",
      initial: "/trips/trip-1/",
    });
    render(element);
    fireEvent.click(await screen.findByRole("button", { name: /^Mark as done/ }));
    expect(reminder()).toBeNull();
    expect(screen.getByText("Every visa and permit is marked as done.")).toHaveFocus();
  });

  it("brings up a second visit that needs its own permit", async () => {
    vi.setSystemTime(new Date("2027-02-20T10:00:00"));
    await renderHome({
      destinations: [destination("dest-1", "SC", "Victoria"), destination("dest-2", "MU", null)],
      days: [
        day("d1", 0, { date: "2027-03-10" }),
        day("d2", 1, { date: "2027-03-12", destinationId: "dest-2" }),
        day("d3", 2, { date: "2027-03-16" }),
      ],
      checklist: line({ label: "Travel authorisation for Seychelles", done: true }) as never,
    });
    const card = await screen.findByRole("region", { name: "Before you go" });
    expect(card).toHaveTextContent(/Travel authorisation \(visit 2\)Apply by Tue, 9 Mar 2027/);
    expect(card).toHaveTextContent("You enter more than once: each visit needs its own.");
  });

  it("stays away when no country asks for one, or the visit is over", async () => {
    await renderHome({ destinations: [destination("dest-1", "JP", "Tokyo")] });
    expect(reminder()).toBeNull();
    cleanup();
    vi.setSystemTime(new Date("2027-04-01T10:00:00"));
    await renderHome(korea);
    expect(reminder()).toBeNull();
    cleanup();
    // Korea is on the trip but was never given a day.
    await renderHome({ ...korea, days: [korea.days[1]!] });
    expect(reminder()).toBeNull();
  });

  it("doesn't nag someone whose passport isn't Malaysian", async () => {
    const save = (nationality: string) =>
      localStorage.setItem(
        "wayfare:traveller-details:me",
        JSON.stringify({ travellers: [{ id: "a", nationality }], stays: {} }),
      );
    save("SG");
    await renderHome(korea);
    expect(reminder()).toBeNull();
    cleanup();
    save("MY");
    await renderHome(korea);
    expect(reminder()).not.toBeNull();
  });
});

describe("timeDifferenceText", () => {
  it("words the difference from the traveller's zone", async () => {
    const { timeDifferenceText } = await import("@/components/home/home-utils");
    expect(timeDifferenceText(0)).toBe("Same time as you");
    expect(timeDifferenceText(1)).toBe("1 h ahead of you");
    expect(timeDifferenceText(-5.5)).toBe("5 h 30 min behind you");
    expect(timeDifferenceText(null)).toBeNull();
  });
});
