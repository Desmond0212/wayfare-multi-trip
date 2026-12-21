import { describe, expect, it } from "vitest";
import { positionAt } from "@/lib/model";

const rows = [
  { id: "a", position: 1 },
  { id: "b", position: 2 },
  { id: "c", position: 3 },
  { id: "d", position: 4 },
];
const order = (moving: string, index: number) =>
  rows
    .map((r) => (r.id === moving ? { ...r, position: positionAt(rows, moving, index) } : r))
    .sort((x, y) => x.position - y.position)
    .map((r) => r.id)
    .join("");

describe("positionAt", () => {
  it("drops a stop where it was let go", () => {
    expect(order("a", 2)).toBe("bcad");
    expect(order("d", 0)).toBe("dabc");
    expect(order("b", 3)).toBe("acdb");
    expect(order("c", 1)).toBe("acbd");
  });
  it("clamps an index past either end", () => {
    expect(order("b", 99)).toBe("acdb");
    expect(order("c", -5)).toBe("cabd");
  });
});
