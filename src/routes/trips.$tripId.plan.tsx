import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarPlus, Footprints, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { AddStopSheet } from "@/components/plan/AddStopSheet";
import { CommentsSheet } from "@/components/plan/CommentsSheet";
import { DayEditor } from "@/components/plan/DayEditor";
import { DayView } from "@/components/plan/DayView";
import { StopEditor } from "@/components/plan/StopEditor";
import { dayTitles } from "@/components/plan/plan-utils";
import { useTrip } from "@/components/trip/TripContext";
import type { Day, Stop } from "@/lib/model";
import { activeEditors, presenceLine } from "@/lib/presence";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/trips/$tripId/plan")({
  validateSearch: (search: Record<string, unknown>): { day?: string } =>
    typeof search["day"] === "string" && search["day"] ? { day: search["day"] } : {},
  head: () => ({ meta: [{ title: "Plan · Wayfare" }] }),
  component: Plan,
});

const WALK_LIMITS = [0.3, 0.5, 0.8, 1, 1.2, 1.5, 2, 2.5, 3, 4, 5];

function nextDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function Plan() {
  const { trip, tripId, actions, me } = useTrip();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [editingDay, setEditingDay] = useState<Day | null>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [editingStop, setEditingStop] = useState<Stop | null>(null);
  const [commenting, setCommenting] = useState<{ stop: Stop; title: string } | null>(null);

  const days = trip.days;
  const selected = days.find((d) => d.id === search.day) ?? days[0];
  const titles = useMemo(
    () => new Map(days.map((d, i) => [d.id, dayTitles(d, i, trip.destinations)])),
    [days, trip.destinations],
  );
  const dayLabels = useMemo(() => new Map([...titles].map(([id, t]) => [id, t.heading])), [titles]);
  const presence = presenceLine(activeEditors(trip.members, me.user.id));

  function selectDay(id: string) {
    void navigate({ search: { day: id }, replace: true });
  }

  function addDay() {
    const last = days[days.length - 1];
    const id = actions.addDay({
      date: nextDate(last?.date ?? trip.trip?.startDate ?? null) ?? null,
      destinationId: last?.destinationId ?? trip.destinations[0]?.id ?? null,
    });
    selectDay(id);
  }

  const stopCount = (dayId: string) => trip.stops.filter((s) => s.dayId === dayId).length;

  return (
    <div className="px-4 pb-6 pt-[calc(1rem+env(safe-area-inset-top))] sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight">Plan</h1>
        <div className="flex items-center gap-2">
          {presence && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
              <Users className="size-3.5" aria-hidden /> {presence}
            </span>
          )}
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Footprints className="size-3.5" aria-hidden />
            <span className="sr-only sm:not-sr-only">Walk up to</span>
            <select
              aria-label="Longest leg you'd walk"
              value={trip.prefs.walkLimitKm}
              onChange={(e) => actions.setWalkLimit(Number(e.target.value))}
              className="h-11 rounded-xl border border-input bg-card px-2 text-xs font-semibold text-foreground"
            >
              {[...new Set([...WALK_LIMITS, trip.prefs.walkLimitKm])]
                .sort((a, b) => a - b)
                .map((km) => (
                  <option key={km} value={km}>
                    {km < 1 ? `${km * 1000} m` : `${km} km`}
                  </option>
                ))}
            </select>
          </label>
        </div>
      </header>

      {days.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-border px-6 py-10 text-center">
          <p className="font-display text-xl font-semibold">No days yet</p>
          <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">
            {trip.canEdit
              ? "Add a day, then put places and notes in it."
              : "The trip's editors haven't planned any days yet."}
          </p>
          {trip.canEdit && (
            <button
              onClick={addDay}
              className="mt-4 inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-foreground"
            >
              <CalendarPlus className="size-4" aria-hidden /> Add a day
            </button>
          )}
        </div>
      ) : (
        <div className="fold-split mt-4 grid gap-6 sm:grid-cols-[minmax(13rem,18rem)_minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]">
          {/* Days: a chip row on phones, a list in the left pane when unfolded. */}
          <nav aria-label="Days" className="min-w-0">
            <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-col sm:overflow-visible sm:px-0">
              {days.map((day) => {
                const t = titles.get(day.id)!;
                const active = day.id === selected?.id;
                return (
                  <li key={day.id} className="shrink-0 sm:shrink">
                    <button
                      onClick={() => selectDay(day.id)}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "min-h-11 rounded-full px-4 text-sm font-semibold transition-colors sm:flex sm:w-full sm:items-center sm:justify-between sm:rounded-2xl sm:px-4 sm:py-3 sm:text-left",
                        active
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-secondary-foreground",
                      )}
                    >
                      <span className="whitespace-nowrap sm:hidden">{t.chip}</span>
                      <span className="hidden min-w-0 sm:block">
                        <span className="block truncate">{t.heading}</span>
                        {t.label && (
                          <span className="block truncate text-xs font-normal opacity-80">
                            {t.label}
                          </span>
                        )}
                      </span>
                      <span className="hidden text-xs font-normal opacity-80 sm:inline">
                        {stopCount(day.id)} stop{stopCount(day.id) === 1 ? "" : "s"}
                      </span>
                    </button>
                  </li>
                );
              })}
              {trip.canEdit && (
                <li className="shrink-0 sm:shrink">
                  <button
                    onClick={addDay}
                    className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-dashed border-border px-4 text-sm font-semibold sm:w-full sm:justify-center sm:rounded-2xl"
                  >
                    <CalendarPlus className="size-4" aria-hidden /> Add day
                  </button>
                </li>
              )}
            </ul>
            {!trip.canEdit && (
              <p className="mt-3 hidden rounded-2xl bg-clay-soft px-4 py-3 text-xs font-medium text-clay sm:block">
                View only. You can comment on stops and use directions.
              </p>
            )}
          </nav>

          {selected && (
            <DayView
              key={selected.id}
              day={selected}
              heading={titles.get(selected.id)!.heading}
              dayLabels={dayLabels}
              onEditDay={() => setEditingDay(selected)}
              onAddStop={() => setAddingTo(selected.id)}
              onEditStop={setEditingStop}
              onComments={(stop, title) => setCommenting({ stop, title })}
            />
          )}
        </div>
      )}

      {trip.places.length === 0 && trip.canEdit && days.length > 0 && (
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Tip: save places first, then add them to days.{" "}
          <Link
            to="/trips/$tripId/places"
            params={{ tripId }}
            className="font-semibold text-primary underline"
          >
            Go to Places
          </Link>
        </p>
      )}

      <DayEditor
        day={editingDay}
        onClose={() => setEditingDay(null)}
        onRemoved={() => {
          setEditingDay(null);
          void navigate({ search: {}, replace: true });
        }}
      />
      <AddStopSheet dayId={addingTo} onClose={() => setAddingTo(null)} />
      <StopEditor stop={editingStop} onClose={() => setEditingStop(null)} />
      <CommentsSheet
        stop={commenting?.stop ?? null}
        title={commenting?.title ?? ""}
        onClose={() => setCommenting(null)}
      />
    </div>
  );
}
