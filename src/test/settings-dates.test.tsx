import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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

describe("trip settings dates", () => {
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
