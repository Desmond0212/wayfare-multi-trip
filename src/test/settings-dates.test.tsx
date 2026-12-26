import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { besideField } from "@/components/DatePicker";
import { SettingsScreen } from "@/components/more/SettingsScreen";
import { shiftedDayDates } from "@/lib/trip-dates";
import { day, renderInTrip, snapshot } from "@/test/plan-fixtures";

const days = [
  day("d1", 0, { date: "2027-03-12" }),
  day("d2", 1, { date: "2027-03-13" }),
  day("d3", 2, { date: null }),
];

describe("shiftedDayDates", () => {
  it("moves every dated day by the same amount", () => {
    expect(shiftedDayDates(days, "2027-03-12", "2027-04-01")).toEqual([
      { id: "d1", date: "2027-04-01" },
      { id: "d2", date: "2027-04-02" },
    ]);
  });
  it("changes nothing when the first day stays or wasn't set", () => {
    expect(shiftedDayDates(days, "2027-03-12", "2027-03-12")).toEqual([]);
    expect(shiftedDayDates(days, null, "2027-03-12")).toEqual([]);
  });
});

/** The queries of src/hooks/use-wide.ts, answered for a screen of this size. */
function screenOf(width: number, height: number) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) =>
      ({
        matches: query.split(",").some((all) =>
          [...all.matchAll(/\((min|max)-(width|height): ([\d.]+)px\)/g)].every(
            ([, limit, side, px]) => {
              const size = side === "width" ? width : height;
              return limit === "min" ? size >= Number(px) : size <= Number(px);
            },
          ),
        ),
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
}
afterEach(() => vi.restoreAllMocks());

describe("trip settings dates", () => {
  // On its side a phone is wide enough for two months, but not high enough for them and the buttons.
  it.each([
    ["an iPhone", 390, 844, 1],
    ["an iPhone on its side", 844, 390, 1],
    ["a large iPhone on its side", 956, 440, 1],
    ["a closed Duo on its side", 678, 466, 1],
    ["an open Duo", 951, 669, 2],
    ["a laptop", 1280, 800, 2],
  ])("shows on %s as many months as fit", async (_, width, height, months) => {
    screenOf(width, height);
    const { element } = renderInTrip(() => <SettingsScreen />, snapshot({ days }));
    render(element);
    fireEvent.click(await screen.findByLabelText("First day"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("grid")).toHaveLength(months);
    expect(within(dialog).getByRole("button", { name: "Done" })).toBeInTheDocument();
    // A sheet from the bottom always has the whole height; a pop-up may cover its field for it.
    const popUp = !!dialog.closest("[data-radix-popper-content-wrapper]");
    expect(popUp).toBe(months === 2);
  });

  describe("where a calendar of 458 px goes", () => {
    const at = (top: number, screen = 800, calendar = 458) =>
      besideField({ top, bottom: top + 70 }, { top: 0, bottom: screen }, calendar);

    it("is under its field, or over it where only that has the room", () => {
      expect(at(200, 1000)).toEqual({ side: "bottom", gap: 8 });
      expect(at(600)).toEqual({ side: "top", gap: 8 });
    });
    it("covers the field rather than lose a week", () => {
      // 380 px under the field: the calendar ends 8 px above the edge of the screen.
      expect(at(200, 650)).toEqual({ side: "bottom", gap: 380 - 458 - 8 });
      // More room over it: the calendar starts 8 px under the top.
      expect(at(400, 669)).toEqual({ side: "bottom", gap: 8 - 470 });
    });
    it("never goes past the top when it's higher than the screen", () => {
      const { side, gap } = at(200, 650, 900);
      expect(side).toBe("bottom");
      expect(200 + 70 + gap).toBe(8);
    });
  });

  it("goes back to the field when the calendar closes", async () => {
    screenOf(1280, 800);
    const { element } = renderInTrip(() => <SettingsScreen />, snapshot({ days }));
    render(element);
    const first = await screen.findByLabelText("First day");
    first.focus();
    fireEvent.click(first);
    fireEvent.keyDown(await screen.findByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(first).toHaveFocus());
  });

  it("picks new dates on the calendar and moves the days with the first day", async () => {
    const { element, value } = renderInTrip(() => <SettingsScreen />, snapshot({ days }));
    render(element);
    const first = await screen.findByLabelText("First day");
    expect(first).toHaveTextContent("Fri, 12 Mar 2027");

    fireEvent.click(first);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Next month" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Thursday, 1 April 2027" }));
    // The old last day (19 Mar) is now before the first day, so the last day is picked next.
    expect(within(dialog).getByText("Now pick the last day")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Thursday, 8 April 2027" }));

    expect(value.actions.updateDay).toHaveBeenCalledWith("d1", { date: "2027-04-01" });
    expect(value.actions.updateDay).toHaveBeenCalledWith("d2", { date: "2027-04-02" });
    expect(value.actions.updateTrip).toHaveBeenCalledWith({
      startDate: "2027-04-01",
      endDate: "2027-04-08",
    });
  });

  it("sets travellers with the counter", async () => {
    const { element, value } = renderInTrip(() => <SettingsScreen />, snapshot({ days }));
    render(element);
    fireEvent.click((await screen.findAllByRole("button", { name: "More" }))[0]!);
    expect(value.actions.updateTrip).toHaveBeenCalledWith({ travellers: 3 });
  });
});
