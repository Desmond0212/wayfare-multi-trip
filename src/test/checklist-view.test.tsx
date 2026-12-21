import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ChecklistView, type ChecklistTab } from "@/components/checklist/ChecklistView";
import type { ChecklistItem } from "@/lib/model";

const item = (id: string, fields: Partial<ChecklistItem>): ChecklistItem =>
  ({
    id,
    version: 1,
    deleted: false,
    updatedAt: 0,
    updatedBy: null,
    ownerUserId: null,
    label: id,
    category: null,
    done: false,
    position: 1,
    ...fields,
  }) as ChecklistItem;

const items = [
  item("Passport", { category: "Documents", position: 1 }),
  item("Charger", { category: "Electronics", position: 2, done: true }),
  item("Sunscreen", { ownerUserId: "me-1", position: 3 }),
  item("Someone else's", { ownerUserId: "other", position: 4 }),
];

function setup(canEdit: boolean, tab: ChecklistTab) {
  const actions = {
    addChecklistItem: vi.fn(() => "0-0-0-0-0" as const),
    updateChecklistItem: vi.fn(),
    removeChecklistItem: vi.fn(),
  };
  const onTab = vi.fn();
  render(
    <ChecklistView
      items={items}
      myUserId="me-1"
      canEdit={canEdit}
      actions={actions}
      tab={tab}
      onTab={onTab}
    />,
  );
  return { actions, onTab };
}

describe("Checklist", () => {
  it("groups the shared list by category and lets editors change it", () => {
    const { actions } = setup(true, "shared");
    expect(
      within(screen.getByRole("region", { name: "Documents" })).getByText("Passport"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Sunscreen")).toBeNull();
    expect(screen.getByText(/1 of 2 done/)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Passport"));
    expect(actions.updateChecklistItem).toHaveBeenCalledWith("Passport", { done: true });

    fireEvent.change(screen.getByPlaceholderText("Add an item"), { target: { value: "Visa" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(actions.addChecklistItem).toHaveBeenCalledWith("Visa", {
      personal: false,
      category: "Documents",
    });

    fireEvent.click(screen.getByRole("button", { name: "Delete Charger" }));
    expect(actions.removeChecklistItem).toHaveBeenCalledWith("Charger");
  });

  it("keeps the shared list read-only for viewers", () => {
    const { actions } = setup(false, "shared");
    expect(screen.getByLabelText("Passport")).toBeDisabled();
    expect(screen.queryByPlaceholderText("Add an item")).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
    fireEvent.click(screen.getByLabelText("Passport"));
    expect(actions.updateChecklistItem).not.toHaveBeenCalled();
  });

  it("lets viewers edit their own list, and shows only theirs", () => {
    const { actions } = setup(false, "mine");
    expect(screen.getByText("Sunscreen")).toBeInTheDocument();
    expect(screen.queryByText("Someone else's")).toBeNull();
    expect(screen.queryByText("Passport")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Rename Sunscreen" }));
    fireEvent.change(screen.getByLabelText("Rename Sunscreen"), { target: { value: "SPF 50" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(actions.updateChecklistItem).toHaveBeenCalledWith("Sunscreen", { label: "SPF 50" });

    fireEvent.change(screen.getByPlaceholderText("Add an item"), { target: { value: "Hat" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Clothing" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(actions.addChecklistItem).toHaveBeenCalledWith("Hat", {
      personal: true,
      category: "Clothing",
    });
  });

  it("switches tabs", () => {
    const { onTab } = setup(true, "shared");
    fireEvent.click(screen.getByRole("tab", { name: /Mine/ }));
    expect(onTab).toHaveBeenCalledWith("mine");
  });
});
