/** The trip's packing and to-do lists: one shared with everyone, one just for you. */
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { useId, useState } from "react";
import { inputClass, primaryButton } from "@/components/more/ui";
import type { ChecklistItem } from "@/lib/model";
import type { TripActions } from "@/lib/trip-actions";
import { cn } from "@/lib/utils";

export type ChecklistTab = "shared" | "mine";

type ChecklistActions = Pick<
  TripActions,
  "addChecklistItem" | "updateChecklistItem" | "removeChecklistItem"
>;

const SUGGESTED_CATEGORIES = [
  "Documents",
  "Money",
  "Electronics",
  "Clothing",
  "Health",
  "Toiletries",
  "To do",
];
const OTHER = "Other";

export function ChecklistView({
  items,
  myUserId,
  canEdit,
  actions,
  tab,
  onTab,
}: {
  items: ChecklistItem[];
  myUserId: string;
  /** Can change the shared list (owner and editors). */
  canEdit: boolean;
  actions: ChecklistActions;
  tab: ChecklistTab;
  onTab: (tab: ChecklistTab) => void;
}) {
  const shared = items.filter((i) => i.ownerUserId === null);
  // "me" marks a personal item added on this device before the user id was known.
  const mine = items.filter((i) => i.ownerUserId === myUserId || i.ownerUserId === "me");
  const list = tab === "shared" ? shared : mine;
  const editable = tab === "mine" || canEdit;
  const categories = [
    ...new Set([...list.map((i) => i.category ?? OTHER), ...SUGGESTED_CATEGORIES]),
  ];

  const groups = new Map<string, ChecklistItem[]>();
  for (const item of [...list].sort((a, b) => a.position - b.position)) {
    const key = item.category?.trim() || OTHER;
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const done = list.filter((i) => i.done).length;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Lists"
        className="grid grid-cols-2 gap-1 rounded-full bg-secondary p-1"
      >
        {(
          [
            ["shared", `Shared (${shared.length})`],
            ["mine", `Mine (${mine.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => onTab(key)}
            className={cn(
              "min-h-11 rounded-full text-sm font-semibold",
              tab === key ? "bg-card shadow-card" : "text-muted-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <p className="text-sm text-muted-foreground">
        {tab === "shared"
          ? canEdit
            ? "Everyone on the trip sees this list and can tick things off."
            : "Everyone on the trip sees this list. Only people who can edit can change it."
          : "Only you see this list."}
        {list.length > 0 && ` ${done} of ${list.length} done.`}
      </p>

      {editable && (
        <AddItem
          categories={categories}
          onAdd={(label, category) =>
            actions.addChecklistItem(label, {
              personal: tab === "mine",
              category: category === OTHER ? null : category,
            })
          }
        />
      )}

      {list.length === 0 && (
        <div className="rounded-2xl border border-dashed border-border px-6 py-8 text-center text-sm text-muted-foreground">
          {tab === "shared" ? "The shared list is empty." : "Nothing on your list yet."}
        </div>
      )}

      {[...groups].map(([category, rows]) => (
        <section
          key={category}
          className="rounded-2xl border border-border bg-card shadow-card"
          aria-label={category}
        >
          <h2 className="px-4 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {category}
          </h2>
          <ul className="divide-y divide-border">
            {rows.map((item) => (
              <ItemRow key={item.id} item={item} editable={editable} actions={actions} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function AddItem({
  categories,
  onAdd,
}: {
  categories: string[];
  onAdd: (label: string, category: string) => void;
}) {
  const id = useId();
  const [label, setLabel] = useState("");
  const [category, setCategory] = useState(categories[0] ?? OTHER);
  return (
    <form
      className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-3 shadow-card min-[480px]:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        const text = label.trim();
        if (!text) return;
        onAdd(text.slice(0, 200), category);
        setLabel("");
      }}
    >
      <label htmlFor={`${id}-label`} className="sr-only">
        New item
      </label>
      <input
        id={`${id}-label`}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="Add an item"
        maxLength={200}
        className={cn(inputClass, "min-[480px]:flex-1")}
      />
      <div className="flex gap-2">
        <label htmlFor={`${id}-cat`} className="sr-only">
          Category
        </label>
        <select
          id={`${id}-cat`}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className={cn(inputClass, "flex-1 min-[480px]:w-36")}
        >
          {[...categories.filter((c) => c !== OTHER), OTHER].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button type="submit" className={cn(primaryButton, "px-4")} disabled={!label.trim()}>
          <Plus className="size-4" aria-hidden /> Add
        </button>
      </div>
    </form>
  );
}

function ItemRow({
  item,
  editable,
  actions,
}: {
  item: ChecklistItem;
  editable: boolean;
  actions: ChecklistActions;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(item.label);
  const checkboxId = `check-${item.id}`;

  if (editing) {
    return (
      <li className="px-3 py-2">
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            const text = draft.trim();
            if (text && text !== item.label) actions.updateChecklistItem(item.id, { label: text });
            setEditing(false);
          }}
        >
          <label htmlFor={`rename-${item.id}`} className="sr-only">
            Rename {item.label}
          </label>
          <input
            id={`rename-${item.id}`}
            autoFocus
            value={draft}
            maxLength={200}
            onChange={(e) => setDraft(e.target.value)}
            className={cn(inputClass, "flex-1")}
          />
          <button type="submit" className="grid size-11 place-items-center" aria-label="Save">
            <Check className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className="grid size-11 place-items-center"
            aria-label="Cancel"
            onClick={() => {
              setDraft(item.label);
              setEditing(false);
            }}
          >
            <X className="size-4" aria-hidden />
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-1 pl-3 pr-1">
      <input
        id={checkboxId}
        type="checkbox"
        checked={item.done}
        disabled={!editable}
        onChange={(e) => {
          if (editable) actions.updateChecklistItem(item.id, { done: e.target.checked });
        }}
        className="size-5 shrink-0 accent-primary"
      />
      <label
        htmlFor={checkboxId}
        className={cn(
          "min-h-11 min-w-0 flex-1 break-words py-3 pl-2 text-sm",
          item.done && "text-muted-foreground line-through",
        )}
      >
        {item.label}
      </label>
      {editable && (
        <>
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center text-muted-foreground"
            aria-label={`Rename ${item.label}`}
            onClick={() => {
              setDraft(item.label);
              setEditing(true);
            }}
          >
            <Pencil className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            className="grid size-11 shrink-0 place-items-center text-muted-foreground"
            aria-label={`Delete ${item.label}`}
            onClick={() => actions.removeChecklistItem(item.id)}
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </>
      )}
    </li>
  );
}
