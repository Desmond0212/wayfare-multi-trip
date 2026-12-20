import { describe, expect, it } from "vitest";
import { clusterPoints, isActivationKey, pinLabel } from "@/lib/cluster";

describe("clusterPoints", () => {
  it("groups points within the radius and keeps far ones apart", () => {
    const clusters = clusterPoints(
      [
        { id: "a", x: 0, y: 0, item: "a" },
        { id: "b", x: 30, y: 0, item: "b" },
        { id: "c", x: 200, y: 200, item: "c" },
      ],
      44,
    );
    expect(clusters).toHaveLength(2);
    expect(clusters[0]).toMatchObject({ ids: ["a", "b"], x: 15, y: 0 });
    expect(clusters[1]!.items).toEqual(["c"]);
  });
});

describe("pin labels and keys", () => {
  it("adds the star and the distance", () => {
    expect(pinLabel("Café", null)).toBe("Café");
    expect(pinLabel("Café", 0.25, true)).toBe("Café, starred · 250 m");
  });

  it("opens pins with Enter and Space only", () => {
    expect(isActivationKey("Enter")).toBe(true);
    expect(isActivationKey(" ")).toBe(true);
    expect(isActivationKey("a")).toBe(false);
  });
});
