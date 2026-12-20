import { Link } from "@tanstack/react-router";
import { Search, StickyNote } from "lucide-react";
import { useMemo, useState } from "react";
import { useTrip } from "@/components/trip/TripContext";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { CATEGORY_META } from "@/lib/places";
import { cn } from "@/lib/utils";

/** Add a saved place, or a free-text note, to the end of a day. */
export function AddStopSheet({ dayId, onClose }: { dayId: string | null; onClose: () => void }) {
  const { trip, tripId, actions } = useTrip();
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<"place" | "note">("place");
  const [note, setNote] = useState("");

  const inDay = useMemo(
    () => new Set(trip.stops.filter((s) => s.dayId === dayId).map((s) => s.placeId)),
    [trip.stops, dayId],
  );
  const q = query.trim().toLowerCase();
  const matches = trip.places.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.altName ?? "").toLowerCase().includes(q) ||
      (p.address ?? "").toLowerCase().includes(q),
  );

  function close() {
    setQuery("");
    setNote("");
    setMode("place");
    onClose();
  }

  return (
    <Sheet open={!!dayId} onOpenChange={(open) => !open && close()}>
      <SheetContent
        side="bottom"
        className="mx-auto flex max-h-[90svh] max-w-xl flex-col rounded-t-3xl pb-safe"
      >
        <SheetHeader>
          <SheetTitle>Add a stop</SheetTitle>
          <SheetDescription>Pick one of the trip&apos;s places, or write a note.</SheetDescription>
        </SheetHeader>
        <div className="mt-3 grid grid-cols-2 gap-2 px-4" role="tablist">
          {(["place", "note"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                "h-11 rounded-xl text-sm font-semibold",
                mode === m
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground",
              )}
            >
              {m === "place" ? "A place" : "A note"}
            </button>
          ))}
        </div>

        {mode === "place" ? (
          <div className="flex min-h-0 flex-1 flex-col px-4 pb-4">
            <label className="relative mt-3 block">
              <span className="sr-only">Search the trip&apos;s places</span>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search this trip's places"
                className="h-11 pl-9"
              />
            </label>
            <ul className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
              {matches.map((place) => {
                const Icon = CATEGORY_META[place.category].icon;
                return (
                  <li key={place.id}>
                    <button
                      onClick={() => {
                        actions.addStop(dayId!, { placeId: place.id });
                        close();
                      }}
                      className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 text-left"
                    >
                      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{place.name}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {CATEGORY_META[place.category].label}
                          {place.address ? ` · ${place.address}` : ""}
                        </span>
                      </span>
                      {inDay.has(place.id) && (
                        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[0.65rem] font-semibold text-muted-foreground">
                          In this day
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
              {matches.length === 0 && (
                <li className="rounded-xl border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
                  {trip.places.length === 0
                    ? "This trip has no places yet."
                    : "No place matches that."}{" "}
                  <Link
                    to="/trips/$tripId/places"
                    params={{ tripId }}
                    className="font-semibold text-primary underline"
                  >
                    Add places
                  </Link>
                </li>
              )}
            </ul>
          </div>
        ) : (
          <form
            className="space-y-3 px-4 pb-6 pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!note.trim()) return;
              actions.addStop(dayId!, { text: note.trim() });
              close();
            }}
          >
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <StickyNote className="size-4" aria-hidden /> Note
              </span>
              <Input
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Dinner TBD, check out by 11:00…"
                className="h-11"
                autoFocus
              />
            </label>
            <button
              type="submit"
              disabled={!note.trim()}
              className="h-11 w-full rounded-xl bg-primary font-semibold text-primary-foreground disabled:opacity-50"
            >
              Add note
            </button>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}
