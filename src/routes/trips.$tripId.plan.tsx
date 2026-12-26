import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  pointerWithin,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type Modifier,
} from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarPlus, Footprints, GripVertical, StickyNote, Users } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AddStopSheet } from "@/components/plan/AddStopSheet";
import { CommentsSheet } from "@/components/plan/CommentsSheet";
import { DayEditor } from "@/components/plan/DayEditor";
import { DayView } from "@/components/plan/DayView";
import { StopEditor } from "@/components/plan/StopEditor";
import { dayTitles, stopTitle } from "@/components/plan/plan-utils";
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

/** Day targets in the day list have ids like "day:<id>"; everything else is a stop. */
const DAY_TARGET = "day:";
const isDayTarget = (id: unknown) => String(id).startsWith(DAY_TARGET);

/**
 * The day under the pointer wins (drop on a day to move the stop there); otherwise the stop
 * nearest the dragged card, for reordering within the day.
 */
const collision: CollisionDetection = (args) => {
  const days = pointerWithin({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => isDayTarget(c.id)),
  });
  if (days.length) return days;
  return closestCenter({
    ...args,
    droppableContainers: args.droppableContainers.filter((c) => !isDayTarget(c.id)),
  });
};

/**
 * Keeps the small floating card under the pointer. Without this it would sit where the big
 * card's corner was, which can be far from the finger (or off screen).
 */
const underPointer: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
  const start = activatorEvent ? getEventCoordinates(activatorEvent) : null;
  if (!start || !draggingNodeRect) return transform;
  return {
    ...transform,
    x: transform.x + start.x - draggingNodeRect.left - 20,
    y: transform.y + start.y - draggingNodeRect.top - draggingNodeRect.height / 2,
  };
};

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

  // ---- dragging stops: reorder within the day, or drop on another day ----
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const sensors = useSensors(
    // A small movement starts a drag, so a tap on the grip does nothing.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const placesById = useMemo(() => new Map(trip.places.map((p) => [p.id, p])), [trip.places]);
  const titleOfId = (id: string | number) => {
    const stop = trip.stops.find((s) => s.id === id);
    return stop ? stopTitle(stop, stop.placeId ? placesById.get(stop.placeId) : undefined) : "Stop";
  };
  const selectedStops = trip.stops.filter((s) => s.dayId === selected?.id);
  const describeOver = (id: string | number | undefined) => {
    if (id === undefined) return null;
    if (isDayTarget(id)) return `over ${dayLabels.get(String(id).slice(DAY_TARGET.length))}`;
    const at = selectedStops.findIndex((s) => s.id === id) + 1;
    return `at place ${at} of ${selectedStops.length}`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOfId(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${titleOfId(active.id)} is ${describeOver(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${titleOfId(active.id)} dropped ${describeOver(over.id)}.`
        : `${titleOfId(active.id)} dropped.`,
    onDragCancel: ({ active }) => `Moving ${titleOfId(active.id)} was cancelled.`,
  };

  function onDragEnd({ active, over }: DragEndEvent) {
    setDraggingId(null);
    const stop = trip.stops.find((s) => s.id === active.id);
    if (!stop || !over || active.id === over.id) return;
    if (isDayTarget(over.id)) {
      const dayId = String(over.id).slice(DAY_TARGET.length);
      if (dayId === stop.dayId) return;
      const from = { dayId: stop.dayId, position: stop.position };
      actions.moveStop(stop.id, { dayId });
      toast(`Moved ${titleOfId(stop.id)} to ${dayLabels.get(dayId)}`, {
        action: { label: "Undo", onClick: () => actions.moveStop(stop.id, from) },
      });
      return;
    }
    const to = selectedStops.findIndex((s) => s.id === over.id);
    if (to >= 0) actions.moveStopTo(stop.id, to);
  }

  return (
    <div className="px-4 pb-6 pt-[calc(1rem+var(--safe-top))] sm:px-6">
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
        <DndContext
          sensors={sensors}
          collisionDetection={collision}
          accessibility={{ announcements }}
          onDragStart={(e) => setDraggingId(String(e.active.id))}
          onDragCancel={() => setDraggingId(null)}
          onDragEnd={onDragEnd}
        >
          <div className="fold-split mt-4 grid gap-6 sm:grid-cols-[minmax(13rem,18rem)_minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]">
            {/* Days: a chip row on phones, a list in the left pane when unfolded. */}
            <nav aria-label="Days" className="min-w-0">
              <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-col sm:overflow-visible sm:px-0">
                {days.map((day) => {
                  const t = titles.get(day.id)!;
                  const active = day.id === selected?.id;
                  return (
                    <DayTarget
                      key={day.id}
                      dayId={day.id}
                      disabled={!trip.canEdit || active}
                      dragging={draggingId !== null}
                    >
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
                    </DayTarget>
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
                  {trip.guest
                    ? "View only. Directions work for you too."
                    : "View only. You can comment on stops and use directions."}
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
                draggingId={draggingId}
              />
            )}
          </div>
          <DragOverlay dropAnimation={null} modifiers={[underPointer]}>
            {draggingId ? (
              <DragChip
                title={titleOfId(draggingId)}
                note={!trip.stops.find((s) => s.id === draggingId)?.placeId}
              />
            ) : null}
          </DragOverlay>
        </DndContext>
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

/** A day in the day list that accepts a dropped stop while one is being dragged. */
function DayTarget({
  dayId,
  disabled,
  dragging,
  children,
}: {
  dayId: string;
  disabled: boolean;
  dragging: boolean;
  children: ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `${DAY_TARGET}${dayId}`, disabled });
  return (
    <li
      ref={setNodeRef}
      className={cn(
        "shrink-0 rounded-full sm:shrink sm:rounded-2xl",
        // While a stop is dragged, other days show a dashed outline; the one under the
        // pointer gets a solid one.
        dragging && !disabled && "outline-2 outline-offset-2 outline-dashed outline-primary/40",
        isOver && "outline-solid outline-primary",
      )}
    >
      {children}
    </li>
  );
}

/** The small card that follows the pointer while a stop is dragged. */
function DragChip({ title, note }: { title: string; note: boolean }) {
  return (
    <div className="flex max-w-64 cursor-grabbing items-center gap-2 rounded-2xl border border-primary/30 bg-card dark:border-input px-3 py-2.5 text-sm font-semibold shadow-xl">
      {note ? (
        <StickyNote className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      ) : (
        <GripVertical className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      )}
      <span className="truncate">{title}</span>
    </div>
  );
}
