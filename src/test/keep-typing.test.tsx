import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { KeepTyping } from "@/components/places/KeepTyping";
import { mergeBranches } from "@/components/places/PlaceForm";
import { PlaceDetailsPane, PlaceDetailsSheet } from "@/components/places/PlaceDetailsSheet";
import { TripProvider } from "@/components/trip/TripContext";
import type { Place } from "@/lib/model";
import { makePlace, tripValue } from "@/test/places-fixtures";

const market = makePlace({ id: "p1", name: "Market", note: "Gate 5" });
const cafe = makePlace({ id: "p2", name: "Cafe" });

/** The Places and Map screens: a sheet on a closed phone, a pane once it's opened. */
function openPlace(place: Place | null = market, startWide = false) {
  const value = tripValue({ places: [market, cafe] });
  const ui = (at: Place | null, wide: boolean) => (
    <TripProvider value={value}>
      <KeepTyping of={at?.id ?? null}>
        {wide ? (
          <aside>
            <PlaceDetailsPane place={at} onClose={vi.fn()} />
          </aside>
        ) : (
          <PlaceDetailsSheet place={at} onClose={vi.fn()} />
        )}
      </KeepTyping>
    </TripProvider>
  );
  const { rerender } = render(ui(place, startWide));
  return { value, show: (at: Place | null, wide: boolean) => rerender(ui(at, wide)) };
}

const comment = () => screen.getByPlaceholderText<HTMLTextAreaElement>("Add a comment…");
const note = () => screen.getByLabelText<HTMLTextAreaElement>("Your note (optional)");
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

describe("typing about a place while the phone is opened, closed or turned", () => {
  it("keeps a comment that isn't sent, both ways", () => {
    const { show } = openPlace();
    type(comment(), "Meet at the north gate");
    show(market, true);
    expect(comment()).toHaveValue("Meet at the north gate");
    type(comment(), "Meet at the south gate");
    show(market, false);
    expect(comment()).toHaveValue("Meet at the south gate");
  });

  it("keeps the form open with everything typed in it, and saves that", () => {
    const { value, show } = openPlace();
    press("Edit");
    type(note(), "Gate 5, bring cash");
    type(screen.getByLabelText("Address"), "1 Le Loi");
    fireEvent.click(screen.getByRole("button", { name: "Add branch" }));
    type(screen.getByLabelText("Branch 1 name"), "Second shop");
    show(market, true);
    expect(note()).toHaveValue("Gate 5, bring cash");
    expect(screen.getByLabelText("Branch 1 name")).toHaveValue("Second shop");
    press("Save");
    expect(value.actions.updatePlace).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({
        note: "Gate 5, bring cash",
        address: "1 Le Loi",
        branches: [expect.objectContaining({ name: "Second shop" })],
      }),
    );
  });

  it("goes back to the field, with the cursor where it was", () => {
    const { show } = openPlace();
    type(comment(), "Meet at the north gate");
    comment().focus();
    comment().setSelectionRange(8, 8);
    show(market, true);
    expect(comment()).toHaveFocus();
    expect(comment().selectionStart).toBe(8);
  });

  it("never puts the cursor in the form when nobody was typing", () => {
    // A sheet would select the whole name, and one key would then replace it for everyone.
    const { show } = openPlace(market, true);
    press("Edit");
    type(note(), "Gate 5, bring cash");
    show(market, false);
    expect(screen.getByLabelText("Name")).not.toHaveFocus();
    expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
    expect(note()).toHaveValue("Gate 5, bring cash");
  });

  it("keeps a branch's coordinates exactly as typed", () => {
    const { value, show } = openPlace();
    press("Edit");
    press("Add branch");
    const latitude = () => screen.getByLabelText("Branch 1 latitude");
    type(latitude(), "10.");
    show(market, true);
    expect(latitude()).toHaveValue("10.");
    type(latitude(), "10.77");
    press("Save");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Branch 1: Enter both latitude and longitude as numbers, or leave both empty.",
    );
    expect(value.actions.updatePlace).not.toHaveBeenCalled();
    type(screen.getByLabelText("Branch 1 longitude"), "106.7");
    press("Save");
    const saved = vi.mocked(value.actions.updatePlace).mock.calls[0]![1];
    expect(saved.branches).toEqual([{ id: expect.any(String), lat: 10.77, lng: 106.7 }]);
  });

  it("leaves the focus alone when nobody was typing", () => {
    const { show } = openPlace();
    show(market, true);
    type(comment(), "Meet at the north gate");
    comment().focus();
    comment().blur();
    show(market, false);
    expect(comment()).toHaveValue("Meet at the north gate");
    expect(comment()).not.toHaveFocus();
  });

  it("starts clean after Cancel, but keeps the comment", () => {
    const { show } = openPlace();
    type(comment(), "Nice");
    press("Edit");
    type(note(), "Not this");
    show(market, true);
    press("Cancel");
    expect(comment()).toHaveValue("Nice");
    show(market, false);
    press("Edit");
    expect(note()).toHaveValue("Gate 5");
  });

  it("never brings a sent comment back", () => {
    const { value, show } = openPlace();
    type(comment(), "Sent");
    press("Send comment");
    expect(value.actions.addComment).toHaveBeenCalledWith({ placeId: "p1" }, "Sent");
    show(market, true);
    expect(comment()).toHaveValue("");
  });

  it("never shows it on another place, or after closing this one", () => {
    const { show } = openPlace();
    type(comment(), "About the market");
    show(cafe, true);
    expect(comment()).toHaveValue("");
    show(market, true);
    type(comment(), "About the market");
    show(null, true);
    show(market, false);
    expect(comment()).toHaveValue("");
  });

  it("saves only what they changed, so it never undoes somebody else's change", () => {
    const { value, show } = openPlace();
    press("Edit");
    type(note(), "Gate 5, bring cash");
    // Meanwhile another traveller corrects the address and the opening hours.
    show({ ...market, address: "2 Le Loi", openingHours: "Mo-Su 06:00-18:00" }, true);
    press("Save");
    expect(value.actions.updatePlace).toHaveBeenCalledWith("p1", { note: "Gate 5, bring cash" });
  });

  it("keeps a branch somebody else added or changed meanwhile", () => {
    const first = { id: "b1", name: "First", address: "1 Le Loi" };
    const { value, show } = openPlace({ ...market, branches: [first] });
    press("Edit");
    type(screen.getByLabelText("Branch 1 address"), "2 Le Loi");
    const second = { id: "b2", name: "Second", address: "5 Hai Ba Trung" };
    const renamed = { ...first, name: "First shop", openingHours: "Mo-Su" };
    show({ ...market, branches: [renamed, second] }, true);
    press("Save");
    expect(value.actions.updatePlace).toHaveBeenCalledWith(
      "p1",
      expect.objectContaining({ branches: [{ ...renamed, address: "2 Le Loi" }, second] }),
    );
  });

  it("puts together what two travellers did to the branches", () => {
    const [a, b, c] = ["a", "b", "c"].map((id) => ({ id, name: id }));
    // Removed here, added there; cleared here; changed here but removed there.
    expect(mergeBranches([a!, b!, c!], [a!, b!], [b!])).toEqual([b, c]);
    expect(mergeBranches([a!], [a!], [{ id: "a" }])).toEqual([{ id: "a" }]);
    expect(mergeBranches([b!], [a!, b!], [{ id: "a", name: "A" }, b!])).toEqual([
      b,
      { id: "a", name: "A" },
    ]);
    expect(mergeBranches([b!], [a!, b!], [a!, b!, c!])).toEqual([b, c]);
  });

  it("says a typed branch address is a traveller's, but not a new name", () => {
    const branches = [{ id: "b1", name: "First", address: "1 Le Loi", openingHours: "Mo-Su" }];
    const { value } = openPlace({ ...market, branches });
    press("Edit");
    type(screen.getByLabelText("Branch 1 name"), "Old shop");
    press("Save");
    expect(value.actions.updatePlace).toHaveBeenLastCalledWith("p1", {
      branches: [{ ...branches[0], name: "Old shop" }],
    });
    press("Edit");
    type(screen.getByLabelText("Branch 1 address"), "2 Le Loi");
    press("Save");
    expect(value.actions.updatePlace).toHaveBeenLastCalledWith("p1", {
      branches: [{ ...branches[0], address: "2 Le Loi" }],
      factsSource: "traveller",
      fetchedOn: expect.any(String),
    });
  });

  it("says what's wrong next to Save, and when a pin looks swapped", () => {
    openPlace();
    press("Edit");
    type(screen.getByLabelText("Latitude"), "106.7");
    type(screen.getByLabelText("Longitude"), "10.77");
    press("Save");
    const message = screen.getByRole("alert");
    expect(message).toHaveTextContent("Are they swapped?");
    expect(message.parentElement).toContainElement(screen.getByRole("button", { name: "Save" }));
    expect(message.parentElement).toHaveClass("sticky");
  });

  it("doesn't show a place in a city it isn't in", () => {
    const { value } = openPlace({ ...market, destinationId: "removed-from-the-trip" });
    press("Edit");
    const city = screen.getByLabelText<HTMLSelectElement>("City");
    expect(city.selectedOptions[0]).toHaveTextContent("No city");
    const other = [...city.options].find((o) => o.value)!.value;
    type(city, other);
    press("Save");
    expect(value.actions.updatePlace).toHaveBeenCalledWith("p1", { destinationId: other });
  });

  it("saves nothing when nothing changed", () => {
    const { value } = openPlace();
    press("Edit");
    press("Save");
    expect(value.actions.updatePlace).not.toHaveBeenCalled();
    expect(comment()).toBeInTheDocument();
  });

  it("saves both halves of a moved pin, and says it's a traveller's", () => {
    const { value } = openPlace({ ...market, lat: 10.77, lng: 106.69 });
    press("Edit");
    type(screen.getByLabelText("Latitude"), "10.78");
    press("Save");
    expect(value.actions.updatePlace).toHaveBeenCalledWith("p1", {
      lat: 10.78,
      lng: 106.69,
      factsSource: "traveller",
      fetchedOn: expect.any(String),
      coordinatesApproximate: false,
    });
  });

  it("doesn't open the place over Add a place when the phone is closed", () => {
    const text = readFileSync("src/routes/trips.$tripId.places.tsx", "utf8");
    expect(text).toContain("<PlaceDetailsSheet place={adding ? null : selected}");
  });

  it.each(["places", "map"])(
    "is in use on the %s screen, around the sheet and the pane",
    (name) => {
      const text = readFileSync(`src/routes/trips.$tripId.${name}.tsx`, "utf8");
      const inside = text.slice(text.indexOf("<KeepTyping"), text.lastIndexOf("</KeepTyping>"));
      expect(inside).toMatch(
        name === "places" ? /<PlaceDetailsPane[^]*<PlaceDetailsSheet/ : /<MapPanes/,
      );
    },
  );
});
