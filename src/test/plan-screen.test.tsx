import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route as PlanRoute } from "@/routes/trips.$tripId.plan";
import { day, member, place, renderInTrip, snapshot, stop } from "@/test/plan-fixtures";

const Plan = PlanRoute.options.component!;

function trip(canEdit: boolean) {
  return snapshot({
    canEdit,
    myRole: canEdit ? "owner" : "viewer",
    members: [
      member("me", "Desmond", canEdit ? "owner" : "viewer"),
      member("u1", "Mei", "editor", Date.now() - 10_000),
      ...(canEdit ? [] : [member("own", "Ana", "owner")]),
    ],
    days: [day("d1", 0, { date: "2027-03-12" }), day("d2", 1, { date: "2027-03-13" })],
    places: [
      place("p1", "Ichiran Shibuya", 35.66, 139.7),
      place("p2", "Shibuya Sky", 35.658, 139.702),
    ],
    stops: [
      stop("s1", "d1", 0, { placeId: "p1", time: "12:30", slot: "lunch" }),
      stop("s2", "d1", 1, { kind: "note", text: "Buy a Suica card" }),
      stop("s3", "d2", 0, { placeId: "p2" }),
    ],
  });
}

async function renderPlan(canEdit: boolean, initial = "/trips/trip-1/plan") {
  const { element } = renderInTrip(() => <Plan />, trip(canEdit), {
    path: "/trips/$tripId/plan",
    initial,
  });
  render(element);
  await screen.findByRole("heading", { name: "Plan" });
}

beforeEach(() => {
  localStorage.clear();
  // Routing is not under test here; keep legs on the straight-line path.
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Promise.reject(new TypeError("offline"))),
  );
});

describe("Plan screen", () => {
  it("shows the first day with day chips, stops and presence", async () => {
    await renderPlan(true);
    expect(screen.getByText("D1 Tokyo")).toBeInTheDocument();
    expect(screen.getByText("D2 Tokyo")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Ichiran Shibuya" })).toBeInTheDocument();
    expect(screen.getByText("Buy a Suica card")).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Shibuya Sky" })).not.toBeInTheDocument();
    expect(screen.getByText("Mei is editing")).toBeInTheDocument();
  });

  it("opens the day named in the URL", async () => {
    await renderPlan(true, "/trips/trip-1/plan?day=d2");
    expect(screen.getByRole("article", { name: "Shibuya Sky" })).toBeInTheDocument();
    expect(screen.queryByRole("article", { name: "Ichiran Shibuya" })).not.toBeInTheDocument();
  });

  it("falls back to the first day when the URL's day is gone", async () => {
    await renderPlan(true, "/trips/trip-1/plan?day=missing");
    expect(screen.getByRole("article", { name: "Ichiran Shibuya" })).toBeInTheDocument();
  });

  it("gives editors the edit controls", async () => {
    await renderPlan(true);
    expect(screen.getByRole("button", { name: /add a stop/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /add day/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Edit day" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Drag to reorder Ichiran Shibuya" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Drag to reorder Buy a Suica card" }),
    ).toBeInTheDocument();
  });

  it("hides edit controls from viewers but lets them comment", async () => {
    await renderPlan(false);
    expect(screen.queryByRole("button", { name: /add a stop/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add day/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit day" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /more for|stop actions/i }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /comment/i }).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /drag to reorder/i })).not.toBeInTheDocument();
  });

  it("numbers a day's places in order, skipping notes", async () => {
    const t = snapshot({
      days: [day("d1", 0, { date: "2027-03-12" })],
      places: [
        place("p1", "Senso-ji", 35.71, 139.79),
        place("p2", "Ueno Park", 35.715, 139.773),
        place("p3", "Ameyoko", 35.71, 139.774),
      ],
      stops: [
        stop("s1", "d1", 0, { placeId: "p1" }),
        stop("s2", "d1", 1, { kind: "note", text: "Lunch break" }),
        stop("s3", "d1", 2, { placeId: "p2" }),
        stop("s4", "d1", 3, { placeId: "p3" }),
      ],
    });
    const { element } = renderInTrip(() => <Plan />, t, {
      path: "/trips/$tripId/plan",
      initial: "/trips/trip-1/plan",
    });
    render(element);
    await screen.findByRole("heading", { name: "Plan" });
    const numberIn = (name: string) =>
      screen.getByRole("article", { name }).querySelector("button span, span span")?.textContent;
    expect(numberIn("Senso-ji")).toBe("1");
    expect(numberIn("Ueno Park")).toBe("2");
    expect(numberIn("Ameyoko")).toBe("3");
  });
});
