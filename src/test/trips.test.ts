import { describe, expect, it } from "vitest";
import type { TripSummary } from "@/lib/api-client";
import { initials } from "@/lib/initials";
import { daysUntil, flagEmoji, formatDateRange, groupTrips } from "@/lib/trips";

function trip(over: Partial<TripSummary>): TripSummary {
  return {
    id: "t",
    title: "Trip",
    startDate: null,
    endDate: null,
    role: "owner",
    memberCount: 1,
    countries: [],
    ownerName: null,
    ...over,
  };
}

describe("trip lists", () => {
  const today = "2026-12-20";

  it("puts own future and undated trips in Upcoming, others' in Shared, ended ones in Past", () => {
    const groups = groupTrips(
      [
        trip({ id: "mine", startDate: "2026-12-25", endDate: "2026-12-27" }),
        trip({ id: "undated" }),
        trip({ id: "theirs", role: "viewer", startDate: "2027-03-01" }),
        // An admin of somebody else's trip: it doesn't move out of Shared.
        trip({ id: "helping", role: "owner", mainAdmin: false, startDate: "2027-04-01" }),
        trip({ id: "now", startDate: "2026-12-18", endDate: "2026-12-20" }),
        trip({ id: "old", startDate: "2025-01-01", endDate: "2025-01-05" }),
        trip({ id: "older", startDate: "2024-01-01", endDate: "2024-01-05", role: "editor" }),
      ],
      today,
    );
    expect(groups.upcoming.map((t) => t.id)).toEqual(["mine", "undated", "now"]);
    expect(groups.shared.map((t) => t.id)).toEqual(["theirs", "helping"]);
    expect(groups.past.map((t) => t.id)).toEqual(["older", "old"]);
  });

  it("counts days to the start", () => {
    expect(daysUntil("2026-12-25", today)).toBe(5);
    expect(daysUntil("2026-12-20", today)).toBeNull();
    expect(daysUntil(null, today)).toBeNull();
  });
});

describe("formatting", () => {
  it("formats date ranges compactly", () => {
    expect(formatDateRange("2026-12-25", "2026-12-27")).toBe("25–27 Dec 2026");
    expect(formatDateRange("2027-03-30", "2027-04-02")).toBe("30 Mar – 2 Apr 2027");
    expect(formatDateRange("2026-12-30", "2027-01-02")).toBe("30 Dec 2026 – 2 Jan 2027");
    expect(formatDateRange("2026-12-25", null)).toBe("25 Dec 2026");
    expect(formatDateRange(null, null)).toBe("Dates not set");
  });

  it("turns country codes into flags", () => {
    expect(flagEmoji("jp")).toBe("🇯🇵");
    expect(flagEmoji("XYZ")).toBe("");
  });

  it("makes initials", () => {
    expect(initials("Mei Tan")).toBe("MT");
    expect(initials("alex")).toBe("A");
    expect(initials("  ")).toBe("?");
  });
});
