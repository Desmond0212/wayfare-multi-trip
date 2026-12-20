/** Trip settings: details, destinations and days. Editors change them; viewers can only read. */
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  ConfirmButton,
  Field,
  inputClass,
  PageHeader,
  secondaryButton,
  Section,
} from "@/components/more/ui";
import { useTrip } from "@/components/trip/TripContext";
import { CitySearch, CountryPicker } from "@/components/wizard/pickers";
import { countryName, currencyName, currencyOptions, flagEmoji } from "@/lib/countries";
import { isIsoDate, positionBetween, type Day, type Destination } from "@/lib/model";
import { cn } from "@/lib/utils";

const destinationLabel = (d: Pick<Destination, "city" | "countryCode">) =>
  d.city ?? countryName(d.countryCode);

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function nextDate(date: string | null): string | null {
  return date ? addDays(date, 1) : null;
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function SettingsScreen() {
  const { tripId, trip } = useTrip();
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Trip settings"
        subtitle={trip.canEdit ? trip.trip?.title : "You can view these details, not change them."}
        back={{ tripId, label: "More" }}
      />
      <div className="fold-split mt-4 grid gap-4 px-5 sm:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Details />
          <Destinations />
        </div>
        <div className="min-w-0">
          <Days />
        </div>
      </div>
    </div>
  );
}

function Details() {
  const { trip, actions } = useTrip();
  const t = trip.trip;
  const readOnly = !trip.canEdit;
  const [title, setTitle] = useState(t?.title ?? "");
  const [start, setStart] = useState(t?.startDate ?? "");
  const [end, setEnd] = useState(t?.endDate ?? "");
  useEffect(() => setTitle(t?.title ?? ""), [t?.title]);
  useEffect(() => setStart(t?.startDate ?? ""), [t?.startDate]);
  useEffect(() => setEnd(t?.endDate ?? ""), [t?.endDate]);
  const datesBad = Boolean(start && end && end < start);

  /** A new first day moves the whole trip: the last day and every dated day shift with it. */
  function moveStart(nextStart: string) {
    const oldStart = t?.startDate;
    if (oldStart && isIsoDate(oldStart) && isIsoDate(nextStart)) {
      const shift = daysBetween(oldStart, nextStart);
      if (shift === 0) return;
      for (const day of trip.days) {
        if (day.date && isIsoDate(day.date))
          actions.updateDay(day.id, { date: addDays(day.date, shift) });
      }
      saveDates(nextStart, end && isIsoDate(end) ? addDays(end, shift) : nextStart);
      return;
    }
    saveDates(nextStart, end && end >= nextStart ? end : nextStart);
  }

  function saveDates(nextStart: string, nextEnd: string) {
    setStart(nextStart);
    setEnd(nextEnd);
    if (nextStart && nextEnd && nextEnd < nextStart) return;
    actions.updateTrip({ startDate: nextStart || null, endDate: nextEnd || null });
  }

  return (
    <Section title="Details">
      <fieldset disabled={readOnly} className="space-y-4">
        <Field label="Trip name" htmlFor="set-title">
          <input
            id="set-title"
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              const next = title.trim();
              if (next && next !== t?.title) actions.updateTrip({ title: next });
              else setTitle(t?.title ?? "");
            }}
            className={inputClass}
          />
        </Field>
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Field label="First day" htmlFor="set-start">
            <input
              id="set-start"
              type="date"
              value={start}
              onChange={(e) => moveStart(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Last day" htmlFor="set-end">
            <input
              id="set-end"
              type="date"
              value={end}
              min={start || undefined}
              onChange={(e) => saveDates(start, e.target.value)}
              className={inputClass}
            />
          </Field>
        </div>
        {datesBad && (
          <p role="alert" className="text-sm text-destructive">
            The last day can&apos;t be before the first day.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          Moving the first day moves the whole trip, days included. Changing only the last day
          leaves the days as they are.
        </p>
        <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
          <Field label="Travellers" htmlFor="set-travellers">
            <input
              id="set-travellers"
              type="number"
              inputMode="numeric"
              min={1}
              max={50}
              value={t?.travellers ?? ""}
              onChange={(e) => {
                const n = Number(e.target.value);
                actions.updateTrip({
                  travellers: e.target.value && n >= 1 ? Math.min(50, Math.round(n)) : null,
                });
              }}
              className={inputClass}
            />
          </Field>
          <Field label="Trip currency" htmlFor="set-currency">
            <select
              id="set-currency"
              value={t?.currency ?? ""}
              onChange={(e) => actions.updateTrip({ currency: e.target.value || null })}
              className={inputClass}
            >
              <option value="">Not set</option>
              {currencyOptions().map((code) => (
                <option key={code} value={code}>
                  {code} · {currencyName(code)}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </fieldset>
    </Section>
  );
}

function Destinations() {
  const { trip, actions } = useTrip();
  const list = trip.destinations;
  const [adding, setAdding] = useState<string | null>(null);

  function move(index: number, by: -1 | 1) {
    const target = index + by;
    const before = by === -1 ? list[target - 1]?.position : list[target]!.position;
    const after = by === -1 ? list[target]!.position : list[target + 1]?.position;
    actions.updateDestination(list[index]!.id, { position: positionBetween(before, after) });
  }

  return (
    <Section title="Destinations" description="In the order you visit them.">
      {list.length === 0 && <p className="text-sm text-muted-foreground">No destinations yet.</p>}
      <ol className="space-y-2">
        {list.map((d, index) => {
          const days = trip.days.filter((day) => day.destinationId === d.id).length;
          return (
            <li
              key={d.id}
              className="flex items-center gap-1 rounded-xl border border-border bg-background py-1 pl-3 pr-1"
            >
              <span aria-hidden className="text-xl">
                {flagEmoji(d.countryCode)}
              </span>
              <span className="min-w-0 flex-1 px-1">
                <span className="block truncate font-medium">{destinationLabel(d)}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {d.city ? `${countryName(d.countryCode)} · ` : ""}
                  {days} day{days === 1 ? "" : "s"}
                </span>
              </span>
              {trip.canEdit && (
                <>
                  <button
                    type="button"
                    className="grid size-11 shrink-0 place-items-center disabled:opacity-30"
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    aria-label={`Move ${destinationLabel(d)} earlier`}
                  >
                    <ArrowUp className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="grid size-11 shrink-0 place-items-center disabled:opacity-30"
                    disabled={index === list.length - 1}
                    onClick={() => move(index, 1)}
                    aria-label={`Move ${destinationLabel(d)} later`}
                  >
                    <ArrowDown className="size-4" aria-hidden />
                  </button>
                  <ConfirmButton
                    className="grid size-11 shrink-0 place-items-center text-destructive disabled:opacity-30"
                    disabled={list.length === 1}
                    title={`Remove ${destinationLabel(d)}?`}
                    description={
                      days
                        ? `${days} day${days === 1 ? " is" : "s are"} set to ${destinationLabel(d)}. They stay in the plan without a destination.`
                        : "Places you saved there stay on the trip."
                    }
                    confirmLabel="Remove"
                    onConfirm={() => actions.removeDestination(d.id)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                    <span className="sr-only">{`Remove ${destinationLabel(d)}`}</span>
                  </ConfirmButton>
                </>
              )}
            </li>
          );
        })}
      </ol>

      {trip.canEdit &&
        (adding ? (
          <div className="mt-4 space-y-3 rounded-xl border border-border p-3">
            <div className="flex items-center gap-2">
              <span aria-hidden className="text-xl">
                {flagEmoji(adding)}
              </span>
              <p className="flex-1 font-semibold">{countryName(adding)}</p>
              <button
                type="button"
                className="grid size-11 place-items-center"
                aria-label="Cancel adding"
                onClick={() => setAdding(null)}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <CitySearch
              countryCode={adding}
              onPick={(city) => {
                actions.addDestination({ countryCode: adding, ...city });
                setAdding(null);
              }}
            />
            <button
              type="button"
              className={secondaryButton}
              onClick={() => {
                actions.addDestination({ countryCode: adding });
                setAdding(null);
              }}
            >
              Add {countryName(adding)} without a city
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <CountryPicker label="Add a destination" onPick={setAdding} />
          </div>
        ))}
    </Section>
  );
}

function Days() {
  const { trip, actions } = useTrip();
  const days = trip.days;
  const readOnly = !trip.canEdit;

  function addDay() {
    const last: Day | undefined = days[days.length - 1];
    actions.addDay({
      date: last ? nextDate(last.date) : (trip.trip?.startDate ?? null),
      destinationId: last?.destinationId ?? trip.destinations[0]?.id ?? null,
    });
  }

  return (
    <Section
      title={`Days (${days.length})`}
      description="Each day's date and where you are. Plans for each day live on the Plan tab."
    >
      {days.length === 0 && <p className="text-sm text-muted-foreground">No days yet.</p>}
      <ol className="divide-y divide-border">
        {days.map((day, index) => {
          const stops = trip.stops.filter((s) => s.dayId === day.id).length;
          return (
            <li key={day.id} className="space-y-2 py-3 first:pt-0">
              <div className="flex items-center gap-2">
                <p className="flex-1 font-semibold">
                  Day {index + 1}
                  {day.label ? ` · ${day.label}` : ""}
                </p>
                {!readOnly && (
                  <ConfirmButton
                    className="grid size-11 shrink-0 place-items-center text-destructive"
                    title={`Remove Day ${index + 1}?`}
                    description={
                      stops
                        ? `Its ${stops} plan item${stops === 1 ? "" : "s"} go with it. Saved places stay on the trip.`
                        : "It has nothing planned yet."
                    }
                    confirmLabel="Remove day"
                    onConfirm={() => actions.removeDay(day.id)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                    <span className="sr-only">{`Remove Day ${index + 1}`}</span>
                  </ConfirmButton>
                )}
              </div>
              <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
                <div>
                  <label htmlFor={`day-date-${day.id}`} className="sr-only">
                    Date of Day {index + 1}
                  </label>
                  <input
                    id={`day-date-${day.id}`}
                    type="date"
                    disabled={readOnly}
                    value={day.date ?? ""}
                    onChange={(e) => actions.updateDay(day.id, { date: e.target.value || null })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor={`day-dest-${day.id}`} className="sr-only">
                    Destination of Day {index + 1}
                  </label>
                  <select
                    id={`day-dest-${day.id}`}
                    disabled={readOnly}
                    value={day.destinationId ?? ""}
                    onChange={(e) =>
                      actions.updateDay(day.id, { destinationId: e.target.value || null })
                    }
                    className={inputClass}
                  >
                    <option value="">No destination</option>
                    {trip.destinations.map((d) => (
                      <option key={d.id} value={d.id}>
                        {flagEmoji(d.countryCode)} {destinationLabel(d)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {!readOnly && (
        <button
          type="button"
          className={cn(secondaryButton, "mt-3 w-full")}
          disabled={days.length >= 120}
          onClick={addDay}
        >
          <Plus className="size-4" aria-hidden /> Add a day
        </button>
      )}
    </Section>
  );
}
