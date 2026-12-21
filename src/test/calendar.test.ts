import { describe, expect, it } from "vitest";
import { addMonths, daysInRange, monthGrid, pickInRange, todayIso } from "@/lib/calendar";

describe("monthGrid", () => {
  it("starts on the Monday on or before the 1st and covers six weeks", () => {
    const grid = monthGrid({ year: 2026, month: 11 }); // December 2026 starts on a Tuesday
    expect(grid).toHaveLength(42);
    expect(grid[0]).toEqual({ date: "2026-11-30", inMonth: false });
    expect(grid[1]).toEqual({ date: "2026-12-01", inMonth: true });
    expect(grid[31]).toEqual({ date: "2026-12-31", inMonth: true });
    expect(grid[32]).toEqual({ date: "2027-01-01", inMonth: false });
  });

  it("puts a month that starts on Monday in the first cell", () => {
    expect(monthGrid({ year: 2027, month: 1 })[0]).toEqual({ date: "2027-02-01", inMonth: true });
  });
});

describe("addMonths", () => {
  it("rolls over years both ways", () => {
    expect(addMonths({ year: 2026, month: 11 }, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths({ year: 2027, month: 0 }, -1)).toEqual({ year: 2026, month: 11 });
  });
});

describe("pickInRange", () => {
  it("picks a first day, then a last day", () => {
    const first = pickInRange({ start: null, end: null }, "2027-03-12", "start");
    expect(first).toEqual({ range: { start: "2027-03-12", end: null }, next: "end" });
    const last = pickInRange(first.range, "2027-03-15", "end");
    expect(last).toEqual({ range: { start: "2027-03-12", end: "2027-03-15" }, next: "done" });
  });

  it("treats a last day before the first as a new first day", () => {
    expect(pickInRange({ start: "2027-03-12", end: null }, "2027-03-10", "end")).toEqual({
      range: { start: "2027-03-10", end: null },
      next: "end",
    });
  });

  it("keeps the last day when a new first day is still before it", () => {
    expect(pickInRange({ start: "2027-03-12", end: "2027-03-15" }, "2027-03-13", "start")).toEqual({
      range: { start: "2027-03-13", end: "2027-03-15" },
      next: "done",
    });
    expect(pickInRange({ start: "2027-03-12", end: "2027-03-15" }, "2027-03-20", "start")).toEqual({
      range: { start: "2027-03-20", end: null },
      next: "end",
    });
  });
});

it("counts trip days including both ends", () => {
  expect(daysInRange("2027-03-12", "2027-03-15")).toBe(4);
  expect(daysInRange("2027-03-12", "2027-03-12")).toBe(1);
});

it("reads today in local time", () => {
  expect(todayIso(new Date("2026-12-21T10:00:00Z"))).toMatch(/^2026-12-2[012]$/);
});
