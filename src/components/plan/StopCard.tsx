import {
  ArrowDown,
  ArrowUp,
  CalendarArrowUp,
  Check,
  Clock,
  GripVertical,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  StickyNote,
  Trash2,
} from "lucide-react";
import { useTrip } from "@/components/trip/TripContext";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { StopLocation } from "@/lib/day-route";
import type { Day, Place, Stop } from "@/lib/model";
import { CATEGORY_META } from "@/lib/places";
import { cn } from "@/lib/utils";
import { SLOT_LABELS } from "@/components/plan/plan-utils";
import type { HTMLAttributes } from "react";

/** What the plan list hands a stop so it can be dragged by its grip. */
export interface DragHandle {
  ref: (element: HTMLElement | null) => void;
  props: HTMLAttributes<HTMLElement>;
}

export function StopCard({
  stop,
  number,
  place,
  location,
  days,
  dayLabels,
  isFirst,
  isLast,
  commentCount,
  onEdit,
  onComments,
  dragHandle = null,
}: {
  stop: Stop;
  /** Position among the day's place stops; null for notes. */
  number: number | null;
  place: Place | undefined;
  location: StopLocation | null;
  days: Day[];
  dayLabels: Map<string, string>;
  isFirst: boolean;
  isLast: boolean;
  commentCount: number;
  onEdit: () => void;
  onComments: () => void;
  dragHandle?: DragHandle | null;
}) {
  const { trip, actions } = useTrip();
  const canEdit = trip.canEdit;
  const isNote = stop.kind === "note" || !stop.placeId;
  const title = isNote ? (stop.text ?? "Note") : (place?.name ?? "Removed place");
  const Icon = place ? CATEGORY_META[place.category].icon : StickyNote;

  return (
    <article className={cn("flex items-start gap-3", stop.done && "opacity-70")} aria-label={title}>
      {canEdit ? (
        <button
          type="button"
          onClick={() => actions.updateStop(stop.id, { done: !stop.done })}
          aria-pressed={stop.done}
          aria-label={stop.done ? `Mark ${title} not done` : `Mark ${title} done`}
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full text-xs font-bold -m-1.5",
          )}
        >
          <StopDot done={stop.done} number={number} note={isNote} />
        </button>
      ) : (
        <span className="-m-1.5 grid size-11 shrink-0 place-items-center">
          <StopDot done={stop.done} number={number} note={isNote} />
        </span>
      )}

      <div className="min-w-0 flex-1 rounded-2xl border border-border bg-card px-3 py-2.5 shadow-card">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h3
              className={cn(
                "font-semibold leading-snug",
                isNote && "font-medium",
                stop.done && "line-through",
              )}
            >
              {title}
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
              {stop.time && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-3" aria-hidden />
                  {stop.time}
                </span>
              )}
              {stop.slot && (
                <span className="rounded-full bg-clay-soft px-2 py-0.5 font-semibold text-clay">
                  {SLOT_LABELS[stop.slot]}
                </span>
              )}
              {place && (
                <span className="inline-flex items-center gap-1">
                  <Icon className="size-3" aria-hidden />
                  {CATEGORY_META[place.category].label}
                </span>
              )}
              {location?.isBranch && <span>· {location.name}</span>}
            </div>
          </div>

          {dragHandle && (
            <button
              type="button"
              ref={dragHandle.ref}
              {...dragHandle.props}
              aria-label={`Drag to reorder ${title}`}
              aria-roledescription="draggable stop"
              className="-mt-1 grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-full text-muted-foreground active:cursor-grabbing"
            >
              <GripVertical className="size-5" aria-hidden />
            </button>
          )}
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={`Options for ${title}`}
                className="-mr-1.5 -mt-1 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground"
              >
                <MoreHorizontal className="size-5" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil className="size-4" aria-hidden /> Edit time, slot and notes
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isFirst}
                  onSelect={() => actions.moveStop(stop.id, { direction: "up" })}
                >
                  <ArrowUp className="size-4" aria-hidden /> Move up
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isLast}
                  onSelect={() => actions.moveStop(stop.id, { direction: "down" })}
                >
                  <ArrowDown className="size-4" aria-hidden /> Move down
                </DropdownMenuItem>
                {days.length > 1 && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>
                      <CalendarArrowUp className="size-4" aria-hidden /> Move to another day
                    </DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      {days
                        .filter((d) => d.id !== stop.dayId)
                        .map((d) => (
                          <DropdownMenuItem
                            key={d.id}
                            onSelect={() => actions.moveStop(stop.id, { dayId: d.id })}
                          >
                            {dayLabels.get(d.id)}
                          </DropdownMenuItem>
                        ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive"
                  onSelect={() => actions.removeStop(stop.id)}
                >
                  <Trash2 className="size-4" aria-hidden /> Remove from this day
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>

        {stop.notes && (
          <p className="mt-1.5 whitespace-pre-wrap text-sm text-muted-foreground">{stop.notes}</p>
        )}

        {place && place.branches.length > 1 && (
          <label className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            <span className="shrink-0">Branch</span>
            <select
              value={stop.branchId ?? ""}
              disabled={!canEdit}
              onChange={(e) => actions.updateStop(stop.id, { branchId: e.target.value || null })}
              className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-xs text-foreground"
            >
              <option value="">Nearest to the stop before</option>
              {place.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name ?? b.address ?? b.id}
                </option>
              ))}
            </select>
          </label>
        )}

        {!trip.guest && (
          <div className="mt-1 flex items-center">
            <button
              type="button"
              onClick={onComments}
              className="-mb-1.5 -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-muted-foreground"
            >
              <MessageCircle className="size-4" aria-hidden />
              {commentCount ? `${commentCount} comment${commentCount === 1 ? "" : "s"}` : "Comment"}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

function StopDot({ done, number, note }: { done: boolean; number: number | null; note: boolean }) {
  if (done) {
    return (
      <span className="grid size-8 place-items-center rounded-full bg-accent text-accent-foreground">
        <Check className="size-4" aria-hidden />
      </span>
    );
  }
  if (note) {
    return (
      <span className="grid size-8 place-items-center rounded-full bg-muted text-muted-foreground">
        <StickyNote className="size-4" aria-hidden />
      </span>
    );
  }
  return (
    <span className="grid size-8 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
      {number}
    </span>
  );
}
