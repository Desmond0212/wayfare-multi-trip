import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SettingsScreen } from "@/components/more/SettingsScreen";
import { day, renderInTrip, snapshot } from "@/test/plan-fixtures";

function setup() {
  const trip = snapshot({
    days: [
      day("d1", 0, { date: "2027-03-12" }),
      day("d2", 1, { date: "2027-03-13" }),
      day("d3", 2, { date: null }),
    ],
  });
  const { element, value } = renderInTrip(() => <SettingsScreen />, trip);
  render(element);
  return value.actions;
}

describe("trip settings dates", () => {
  it("moving the first day moves the last day and every dated day", async () => {
    const actions = setup();
    fireEvent.change(await screen.findByLabelText("First day"), {
      target: { value: "2027-04-01" },
    });
    // 12 Mar → 1 Apr is 20 days later.
    expect(actions.updateDay).toHaveBeenCalledWith("d1", { date: "2027-04-01" });
    expect(actions.updateDay).toHaveBeenCalledWith("d2", { date: "2027-04-02" });
    expect(actions.updateDay).toHaveBeenCalledTimes(2);
    expect(actions.updateTrip).toHaveBeenCalledWith({
      startDate: "2027-04-01",
      endDate: "2027-04-08",
    });
  });

  it("changing only the last day leaves the days alone", async () => {
    const actions = setup();
    fireEvent.change(await screen.findByLabelText("Last day"), {
      target: { value: "2027-03-25" },
    });
    expect(actions.updateDay).not.toHaveBeenCalled();
    expect(actions.updateTrip).toHaveBeenCalledWith({
      startDate: "2027-03-12",
      endDate: "2027-03-25",
    });
  });
});
