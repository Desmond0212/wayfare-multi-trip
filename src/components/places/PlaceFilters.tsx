import { Search, Star, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CATEGORIES, type Category, type Destination } from "@/lib/model";
import { destinationLabel, type PlaceSearch } from "@/lib/place-filters";
import { CATEGORY_META } from "@/lib/places";
import { cn } from "@/lib/utils";

function Chip({
  active,
  onClick,
  children,
  label,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={cn(
        "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors",
        active ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** Search, categories and toggles. Everything is kept in the URL by the caller. */
export function PlaceFilters({
  search,
  onChange,
  destinations,
  presentCategories,
  compact = false,
}: {
  search: PlaceSearch;
  onChange: (next: PlaceSearch) => void;
  destinations: Destination[];
  /** Only categories the trip actually has get a chip. */
  presentCategories: Category[];
  compact?: boolean;
}) {
  const [text, setText] = useState(search.q ?? "");
  // Follow the URL when it changes elsewhere (back button, Clear).
  useEffect(() => setText(search.q ?? ""), [search.q]);
  // Write the search to the URL shortly after typing stops.
  useEffect(() => {
    if ((search.q ?? "") === text) return;
    const timer = setTimeout(() => onChange({ ...search, q: text || undefined }), 250);
    return () => clearTimeout(timer);
  }, [text, search, onChange]);

  const set = (patch: Partial<PlaceSearch>) => onChange({ ...search, ...patch });
  const categories = CATEGORIES.filter((c) => presentCategories.includes(c));

  return (
    <div className="space-y-3">
      {!compact && (
        <label className="relative block">
          <span className="sr-only">Search places</span>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Search saved places"
            className="h-11 w-full rounded-2xl border border-input bg-card pl-10 pr-10 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {text && (
            <button
              type="button"
              onClick={() => setText("")}
              aria-label="Clear search"
              className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground"
            >
              <X className="size-4" aria-hidden />
            </button>
          )}
        </label>
      )}

      {destinations.length > 1 && (
        <div
          className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1"
          role="group"
          aria-label="City"
        >
          <Chip active={!search.city} onClick={() => set({ city: undefined })}>
            All cities
          </Chip>
          {destinations.map((d) => (
            <Chip
              key={d.id}
              active={search.city === d.id}
              onClick={() => set({ city: search.city === d.id ? undefined : d.id })}
            >
              {destinationLabel(d)}
            </Chip>
          ))}
        </div>
      )}

      <div
        className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5"
        role="group"
        aria-label="Filters"
      >
        <Chip
          active={!!search.star}
          onClick={() => set({ star: search.star ? undefined : true })}
          label="Only my starred places"
        >
          <Star className={cn("size-3.5", search.star && "fill-current")} aria-hidden /> Mine
        </Chip>
        {categories.map((category) => {
          const Icon = CATEGORY_META[category].icon;
          return (
            <Chip
              key={category}
              active={search.cat === category}
              onClick={() => set({ cat: search.cat === category ? undefined : category })}
            >
              <Icon className="size-3.5" aria-hidden /> {CATEGORY_META[category].plural}
            </Chip>
          );
        })}
        <Chip
          active={search.visited === "no"}
          onClick={() => set({ visited: search.visited === "no" ? undefined : "no" })}
        >
          Not visited
        </Chip>
        <Chip
          active={search.visited === "yes"}
          onClick={() => set({ visited: search.visited === "yes" ? undefined : "yes" })}
        >
          Visited
        </Chip>
      </div>
    </div>
  );
}
