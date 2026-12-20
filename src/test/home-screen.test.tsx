import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { countdown, nextUp } from "@/components/home/home-utils";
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
  const { element } = renderInTrip(() => <Home />, snapshot(extra), {
    path: "/trips/$tripId/",
    initial: "/trips/trip-1/",
  });
  render(element);
  await screen.findByRole("heading", { name: "Japan in spring" });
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

describe("timeDifferenceText", () => {
  it("words the difference from the traveller's zone", async () => {
    const { timeDifferenceText } = await import("@/components/home/home-utils");
    expect(timeDifferenceText(0)).toBe("Same time as you");
    expect(timeDifferenceText(1)).toBe("1 h ahead of you");
    expect(timeDifferenceText(-5.5)).toBe("5 h 30 min behind you");
    expect(timeDifferenceText(null)).toBeNull();
  });
});
