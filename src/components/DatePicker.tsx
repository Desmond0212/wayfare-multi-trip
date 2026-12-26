/**
 * Wayfare's own calendar, used for every date in the app. A range picker for trip dates
 * (first day, then last day, with the days between shaded) and a single-date picker.
 * Wide screens get a popover (two months for ranges); phones get a bottom sheet. On a phone held
 * sideways a month is as high as the screen, so there the buttons go beside it (`low:`).
 */
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useBarSpace } from "@/hooks/use-bar-space";
import { useIsLow, useIsWide, useTwoMonthsFit } from "@/hooks/use-wide";
import {
  addDays,
  addMonths,
  daysInRange,
  longDate,
  monthGrid,
  monthOf,
  monthTitle,
  pickInRange,
  spokenDate,
  todayIso,
  WEEKDAYS,
  type DateRange,
  type Month,
} from "@/lib/calendar";
import { cn } from "@/lib/utils";

const triggerClass =
  "flex h-11 w-full min-w-0 items-center gap-2 rounded-xl border border-input bg-card px-3 text-left text-base text-foreground focus-visible:outline-2 disabled:opacity-60 sm:text-sm";

// ---------- range ----------

export function DateRangeField({
  start,
  end,
  onChange,
  idPrefix,
  startLabel = "First day",
  endLabel = "Last day",
  disabled = false,
}: {
  start: string | null;
  end: string | null;
  onChange: (range: DateRange) => void;
  idPrefix: string;
  startLabel?: string;
  endLabel?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<"start" | "end">("start");
  // Changes are kept here while the picker is open and saved when a range is complete.
  const [draft, setDraft] = useState<DateRange>({ start, end });

  function openAt(which: "start" | "end") {
    setDraft({ start, end });
    setEditing(which === "end" && !start ? "start" : which);
    setOpen(true);
  }

  function pick(date: string) {
    const { range, next } = pickInRange(draft, date, editing);
    setDraft(range);
    if (next === "done") {
      onChange(range);
      setOpen(false);
    } else {
      setEditing(next);
    }
  }

  function close(save: boolean) {
    if (save && draft.start) onChange({ start: draft.start, end: draft.end ?? draft.start });
    setOpen(false);
  }

  const triggers = (
    <div className="grid grid-cols-1 gap-3 xs:grid-cols-2 tight:grid-cols-1">
      {(["start", "end"] as const).map((which) => {
        const value = which === "start" ? start : end;
        const label = which === "start" ? startLabel : endLabel;
        return (
          <div key={which} className="space-y-1.5">
            <label htmlFor={`${idPrefix}-${which}`} className="block text-sm font-semibold">
              {label}
            </label>
            <button
              id={`${idPrefix}-${which}`}
              type="button"
              disabled={disabled}
              onClick={() => openAt(which)}
              aria-haspopup="dialog"
              className={cn(
                triggerClass,
                open && editing === which && "border-primary ring-2 ring-primary/20",
              )}
            >
              <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className={cn("truncate", !value && "text-muted-foreground")}>
                {value ? longDate(value) : "Pick a date"}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );

  const panel = (
    <RangePanel
      draft={draft}
      editing={editing}
      onEditing={setEditing}
      onPick={pick}
      onClear={() => {
        setDraft({ start: null, end: null });
        setEditing("start");
      }}
      onDone={() => close(true)}
    />
  );

  return (
    <Picker open={open} onClose={() => close(false)} anchor={triggers} title="Trip dates" wide>
      {panel}
    </Picker>
  );
}

function RangePanel({
  draft,
  editing,
  onEditing,
  onPick,
  onClear,
  onDone,
}: {
  draft: DateRange;
  editing: "start" | "end";
  onEditing: (which: "start" | "end") => void;
  onPick: (date: string) => void;
  onClear: () => void;
  onDone: () => void;
}) {
  const isWide = useIsWide();
  const isLow = useIsLow();
  const twoFit = useTwoMonthsFit();
  const [hover, setHover] = useState<string | null>(null);
  // While choosing the last day, hovering shows the range it would make.
  const previewEnd =
    editing === "end" && draft.start && !draft.end && hover && hover >= draft.start ? hover : null;
  const rangeEnd = draft.end ?? previewEnd;
  const days = draft.start && rangeEnd ? daysInRange(draft.start, rangeEnd) : null;

  return (
    <div className={besideClass}>
      <div
        className="grid grid-cols-2 gap-2 low:grid-cols-1"
        role="group"
        aria-label="Which day you're picking"
      >
        {(["start", "end"] as const).map((which) => {
          const value = which === "start" ? draft.start : draft.end;
          return (
            <button
              key={which}
              type="button"
              aria-pressed={editing === which}
              disabled={which === "end" && !draft.start}
              onClick={() => onEditing(which)}
              className={cn(
                "rounded-xl border px-3 py-2 text-left disabled:opacity-50",
                editing === which ? "border-primary bg-accent/60" : "border-border",
              )}
            >
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {which === "start" ? "First day" : "Last day"}
              </span>
              <span className="block truncate text-sm font-semibold">
                {value ? longDate(value) : which === editing ? "Pick on the calendar" : "—"}
              </span>
            </button>
          );
        })}
      </div>

      <Months
        count={isWide && !isLow && twoFit ? 2 : 1}
        initial={(editing === "end" ? (draft.end ?? draft.start) : draft.start) ?? todayIso()}
        onPick={onPick}
        onHover={setHover}
        dayState={(date) => {
          if (date === draft.start && (date === rangeEnd || !rangeEnd)) return "single";
          if (date === draft.start) return "start";
          if (date === rangeEnd) return "end";
          if (draft.start && rangeEnd && date > draft.start && date < rangeEnd) return "between";
          return null;
        }}
      />

      <div className="flex items-center gap-2 border-t border-border pt-3 low:flex-wrap low:border-0 low:p-0">
        <p
          className="min-w-0 flex-1 text-sm low:basis-full text-muted-foreground"
          aria-live="polite"
        >
          {days
            ? `${days} day${days === 1 ? "" : "s"}`
            : draft.start
              ? "Now pick the last day"
              : "Pick the first day"}
        </p>
        <button
          type="button"
          onClick={onClear}
          className="min-h-11 rounded-full px-3 text-sm font-semibold text-muted-foreground"
        >
          Clear
        </button>
        <button
          type="button"
          onClick={onDone}
          className="min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
        >
          Done
        </button>
      </div>
    </div>
  );
}

// ---------- single date ----------

export function DateField({
  id,
  value,
  onChange,
  min,
  max,
  clearable = true,
  disabled = false,
  title = "Pick a date",
}: {
  id: string;
  value: string | null;
  onChange: (date: string | null) => void;
  min?: string | undefined;
  max?: string | undefined;
  clearable?: boolean;
  disabled?: boolean;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = (
    <button
      id={id}
      type="button"
      disabled={disabled}
      onClick={() => setOpen(true)}
      aria-haspopup="dialog"
      className={cn(triggerClass, open && "border-primary ring-2 ring-primary/20")}
    >
      <CalendarDays className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className={cn("truncate", !value && "text-muted-foreground")}>
        {value ? longDate(value) : "No date"}
      </span>
    </button>
  );
  return (
    <Picker open={open} onClose={() => setOpen(false)} anchor={trigger} title={title}>
      <div className={besideClass}>
        <p className="hidden font-semibold low:block" aria-hidden>
          {title}
        </p>
        <Months
          count={1}
          initial={value ?? min ?? todayIso()}
          min={min}
          max={max}
          onPick={(date) => {
            onChange(date);
            setOpen(false);
          }}
          dayState={(date) => (date === value ? "single" : null)}
        />
        {clearable && value && (
          <div className="flex justify-end border-t border-border pt-3 low:items-start low:justify-start low:border-0 low:pt-0">
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-muted-foreground"
            >
              Clear date
            </button>
          </div>
        )}
      </div>
    </Picker>
  );
}

// ---------- shared ----------

/** What to pick above the month, or on a phone held sideways to the left of it. */
const besideClass =
  "space-y-3 low:grid low:grid-cols-[11rem_minmax(0,1fr)] low:grid-rows-[auto_1fr] low:gap-x-6 low:gap-y-3 low:space-y-0";

/** From the calendar to its field, and at least that to the edge of the screen. */
const GAP = 8;

/**
 * Where a calendar goes: under its field, or over it if only that has the room. With too little on
 * both sides it covers the field, so its gap is less than none. One that's higher than the whole
 * screen gets all of it and scrolls.
 */
export function besideField(
  field: { top: number; bottom: number },
  screen: { top: number; bottom: number },
  calendar: number,
): { side: "top" | "bottom"; gap: number } {
  const height = Math.min(calendar, screen.bottom - screen.top - 2 * GAP);
  const over = field.top - screen.top;
  const under = screen.bottom - field.bottom;
  if (under >= height + 2 * GAP) return { side: "bottom", gap: GAP };
  if (over >= height + 2 * GAP) return { side: "top", gap: GAP };
  const top = under >= over ? screen.bottom - GAP - height : screen.top + GAP;
  return { side: "bottom", gap: Math.floor(top - field.bottom) };
}

/** Inside the popover, to measure it as it opens and when the phone is turned. */
function Measured({
  field,
  onPlace,
  children,
}: {
  field: RefObject<HTMLDivElement | null>;
  onPlace: (place: ReturnType<typeof besideField>) => void;
  children: ReactNode;
}) {
  const inside = useRef<HTMLDivElement>(null);
  const bar = useBarSpace();
  useLayoutEffect(() => {
    const measure = () => {
      const popover = inside.current?.parentElement;
      if (!popover || !field.current) return;
      const months = [...popover.querySelectorAll("table")];
      const week = months[0]?.tBodies[0]?.rows[0]?.offsetHeight ?? 0;
      const weeks = Math.max(...months.map((m) => m.tBodies[0]?.rows.length ?? 6));
      const spare =
        (months[0]?.parentElement?.offsetHeight ?? 0) -
        Math.max(...months.map((m) => m.offsetHeight));
      const borders = popover.offsetHeight - popover.clientHeight;
      onPlace(
        besideField(
          field.current.getBoundingClientRect(),
          { top: bar.top, bottom: document.documentElement.clientHeight },
          // Room for a sixth week, so it stays where it is while they go through the months.
          popover.scrollHeight - spare + borders + (6 - weeks) * week,
        ),
      );
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // The sides as well: the field moves when the bar does.
  }, [field, onPlace, bar.top, bar.left, bar.right]);
  return <div ref={inside}>{children}</div>;
}

/**
 * A popover under the field on wide screens, a bottom sheet on phones. On an open foldable or in a
 * low window only a week or two would fit beside the field, so there the popover covers it: the
 * dates are in the popover as well.
 */
function Picker({
  open,
  onClose,
  anchor,
  title,
  wide = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  anchor: ReactNode;
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  const isWide = useIsWide();
  const isLow = useIsLow();
  const twoFit = useTwoMonthsFit();
  const field = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [place, setPlace] = useState<ReturnType<typeof besideField>>({ side: "bottom", gap: GAP });

  if (!isWide || isLow) {
    return (
      <>
        {anchor}
        <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
          <SheetContent
            side="bottom"
            hideClose
            // Lower still, as in a browser on its side: scroll rather than lose the top.
            className="max-h-[calc(var(--page-height)-0.5rem)] overflow-y-auto rounded-t-3xl px-4 pb-safe pt-3 low:mx-auto low:max-w-2xl"
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-muted" aria-hidden />
            <SheetTitle className="mb-3 text-base font-semibold low:sr-only">{title}</SheetTitle>
            <SheetDescription className="sr-only">
              Use the arrow keys to move between days.
            </SheetDescription>
            {children}
          </SheetContent>
        </Sheet>
      </>
    );
  }
  return (
    <Popover open={open} onOpenChange={(next) => !next && onClose()}>
      <PopoverAnchor asChild>
        <div ref={field}>{anchor}</div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        side={place.side}
        sideOffset={place.gap}
        aria-label={title}
        // It opens without a trigger, so it doesn't know itself which field to go back to.
        onOpenAutoFocus={() => {
          const from = document.activeElement;
          opener.current =
            from instanceof HTMLElement && field.current?.contains(from) ? from : null;
        }}
        onCloseAutoFocus={() => {
          if (document.activeElement === document.body)
            opener.current?.focus({ preventScroll: true });
        }}
        className={cn(
          "w-auto max-w-[calc(var(--page-width)-2rem)] rounded-2xl border-border bg-card p-4 shadow-xl",
          wide && twoFit ? "min-w-[38rem]" : "min-w-[19rem]",
        )}
      >
        <Measured field={field} onPlace={setPlace}>
          {children}
        </Measured>
      </PopoverContent>
    </Popover>
  );
}

type DayState = "single" | "start" | "end" | "between" | null;

function Months({
  count,
  initial,
  min,
  max,
  onPick,
  onHover,
  dayState,
}: {
  count: 1 | 2;
  initial: string;
  min?: string | undefined;
  max?: string | undefined;
  onPick: (date: string) => void;
  onHover?: (date: string | null) => void;
  dayState: (date: string) => DayState;
}) {
  const [view, setView] = useState<Month>(() => monthOf(initial));
  const [focus, setFocus] = useState(initial);
  const moved = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const today = todayIso();
  const months = Array.from({ length: count }, (_, i) => addMonths(view, i));
  // The one day reachable with Tab: the focused day if it's shown, else the 1st of the view.
  const focusShown = months.some(
    (m) => m.year === monthOf(focus).year && m.month === monthOf(focus).month,
  );
  const tabTarget = focusShown
    ? focus
    : `${view.year}-${String(view.month + 1).padStart(2, "0")}-01`;

  // After an arrow key, move real focus to the newly focused day.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focus}"]`)?.focus();
  }, [focus, view]);

  const allowed = (date: string) => (!min || date >= min) && (!max || date <= max);

  function moveFocus(date: string) {
    moved.current = true;
    setFocus(date);
    const target = monthOf(date);
    const index = (target.year - view.year) * 12 + (target.month - view.month);
    if (index < 0) setView(target);
    else if (index >= count) setView(addMonths(target, -(count - 1)));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (event.key in step) {
      event.preventDefault();
      moveFocus(addDays(focus, step[event.key]!));
    } else if (event.key === "PageUp" || event.key === "PageDown") {
      event.preventDefault();
      const by = event.key === "PageUp" ? -1 : 1;
      const target = addMonths(monthOf(focus), by);
      const day = Math.min(Number(focus.slice(8)), 28);
      moveFocus(
        `${target.year}-${String(target.month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      );
    }
  }

  return (
    <div
      ref={gridRef}
      onKeyDown={onKeyDown}
      onMouseLeave={() => onHover?.(null)}
      className="low:col-start-2 low:row-span-2 low:row-start-1"
    >
      <div className="mb-2 flex items-center justify-between low:mb-0">
        <button
          type="button"
          onClick={() => setView((v) => addMonths(v, -1))}
          aria-label="Previous month"
          className="grid size-10 place-items-center rounded-full hover:bg-secondary"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>
        <div className="flex flex-1 justify-around">
          {months.map((m) => (
            <p
              key={`${m.year}-${m.month}`}
              className="font-display text-lg font-semibold"
              aria-live="polite"
            >
              {monthTitle(m)}
            </p>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setView((v) => addMonths(v, 1))}
          aria-label="Next month"
          className="grid size-10 place-items-center rounded-full hover:bg-secondary"
        >
          <ChevronRight className="size-5" aria-hidden />
        </button>
      </div>

      {/* Over its field a pop-up grows upwards: always six weeks high, or its buttons would move. */}
      <div
        className={cn(
          "grid items-start gap-6 in-data-[side=top]:min-h-72",
          count === 2 && "grid-cols-2",
        )}
      >
        {months.map((m) => {
          const cells = monthGrid(m);
          // Drop a final week that belongs wholly to the next month.
          const weeks = cells[35]!.inMonth ? 6 : cells[28]!.inMonth ? 5 : 4;
          return (
            <table
              key={`${m.year}-${m.month}`}
              className="w-full border-collapse"
              role="grid"
              aria-label={monthTitle(m)}
            >
              <thead>
                <tr>
                  {WEEKDAYS.map((d) => (
                    <th
                      key={d}
                      scope="col"
                      abbr={d}
                      className="pb-1 text-center text-[11px] font-semibold uppercase text-muted-foreground"
                    >
                      {d.slice(0, 2)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: weeks }, (_, w) => (
                  <tr key={w}>
                    {cells.slice(w * 7, w * 7 + 7).map(({ date, inMonth }) => {
                      if (!inMonth) return <td key={date} aria-hidden />;
                      const state = dayState(date);
                      const ok = allowed(date);
                      const focusable = date === tabTarget;
                      return (
                        <td
                          key={date}
                          className={cn(
                            "p-0 py-0.5 low:py-px",
                            state === "between" && "bg-accent",
                            state === "start" &&
                              "bg-[linear-gradient(to_right,transparent_50%,var(--accent)_50%)]",
                            state === "end" &&
                              "bg-[linear-gradient(to_left,transparent_50%,var(--accent)_50%)]",
                          )}
                        >
                          <button
                            type="button"
                            data-date={date}
                            tabIndex={focusable ? 0 : -1}
                            disabled={!ok}
                            aria-label={spokenDate(date)}
                            aria-pressed={
                              state === "single" || state === "start" || state === "end"
                            }
                            aria-current={date === today ? "date" : undefined}
                            onClick={() => onPick(date)}
                            onFocus={() => setFocus(date)}
                            onMouseEnter={() => onHover?.(date)}
                            className={cn(
                              "relative mx-auto grid size-10 place-items-center rounded-full text-sm tabular-nums low:size-9 transition-colors disabled:pointer-events-none disabled:opacity-30",
                              state === "single" || state === "start" || state === "end"
                                ? "bg-primary font-semibold text-primary-foreground"
                                : state === "between"
                                  ? "text-accent-foreground hover:bg-primary/10 dark:hover:bg-foreground/10"
                                  : "hover:bg-secondary",
                              date === today && !state && "font-bold text-primary",
                            )}
                          >
                            {Number(date.slice(8))}
                            {date === today && (
                              <span
                                className={cn(
                                  "absolute bottom-1 size-1 rounded-full",
                                  state ? "bg-primary-foreground" : "bg-primary",
                                )}
                                aria-hidden
                              />
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          );
        })}
      </div>
    </div>
  );
}
