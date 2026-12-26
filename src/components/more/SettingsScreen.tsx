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
import { countryName, flagEmoji, tripCurrencyFor } from "@/lib/countries";
import { positionBetween, type Day, type Destination } from "@/lib/model";
import { cn } from "@/lib/utils";
import { DateField, DateRangeField } from "@/components/DatePicker";
import { Stepper } from "@/components/Stepper";
import { CountryCurrencies } from "@/components/CountryCurrencies";
import { addDays, type DateRange } from "@/lib/calendar";
import { shiftedDayDates } from "@/lib/trip-dates";

const destinationLabel = (d: Pick<Destination, "city" | "countryCode">) =>
  d.city ?? countryName(d.countryCode);

function nextDate(date: string | null): string | null {
  return date ? addDays(date, 1) : null;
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
  useEffect(() => setTitle(t?.title ?? ""), [t?.title]);

  function saveDates({ start, end }: DateRange) {
    for (const { id, date } of shiftedDayDates(trip.days, t?.startDate ?? null, start)) {
      actions.updateDay(id, { date });
    }
    actions.updateTrip({ startDate: start, endDate: end ?? start });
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
        <DateRangeField
          idPrefix="set"
          start={t?.startDate ?? null}
          end={t?.endDate ?? null}
          disabled={readOnly}
          onChange={saveDates}
        />
        <p className="text-xs text-muted-foreground">
          Moving the first day moves every day&apos;s date with it, so Day 1 stays the first day.
        </p>
        <Field label="Travellers" htmlFor="set-travellers">
          <Stepper
            id="set-travellers"
            value={t?.travellers ?? 1}
            min={1}
            max={50}
            unit={["person", "people"]}
            disabled={readOnly}
            onChange={(n) => actions.updateTrip({ travellers: n })}
          />
        </Field>
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Currency in each country</h3>
          <p className="text-xs text-muted-foreground">
            Each country starts with its own currency. Trip home converts it into your home
            currency.
          </p>
          <CountryCurrencies
            idPrefix="set"
            countries={[...new Set(trip.destinations.map((d) => d.countryCode))]}
            currencyFor={(code) => tripCurrencyFor(t?.currencies, code)}
            onChange={actions.setCountryCurrency}
            disabled={readOnly}
          />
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
                <span className="block truncate font-medium tight:whitespace-normal">
                  {destinationLabel(d)}
                </span>
                <span className="block truncate text-xs text-muted-foreground tight:whitespace-normal">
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
              <div className="grid grid-cols-1 gap-2 xs:grid-cols-2 tight:grid-cols-1">
                <div>
                  <label htmlFor={`day-date-${day.id}`} className="sr-only">
                    Date of Day {index + 1}
                  </label>
                  <DateField
                    id={`day-date-${day.id}`}
                    value={day.date}
                    disabled={readOnly}
                    title={`Date of Day ${index + 1}`}
                    onChange={(date) => actions.updateDay(day.id, { date })}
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
