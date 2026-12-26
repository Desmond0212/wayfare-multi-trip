import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { KeepTyping } from "@/components/places/KeepTyping";
import { PlaceDetailsPane, PlaceDetailsSheet } from "@/components/places/PlaceDetailsSheet";
import { TripProvider } from "@/components/trip/TripContext";
import type { Place } from "@/lib/model";
import { makePlace, tripValue } from "@/test/places-fixtures";

const market = makePlace({ id: "p1", name: "Market", note: "Gate 5" });
const cafe = makePlace({ id: "p2", name: "Cafe" });

/** The Places and Map screens: a sheet on a closed phone, a pane once it's opened. */
function openPlace(place: Place | null = market) {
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
  const { rerender } = render(ui(place, false));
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
