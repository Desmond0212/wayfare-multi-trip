import {
  CarTaxiFront,
  Footprints,
  LocateFixed,
  MapPin,
  Pencil,
  Plus,
  Route as RouteIcon,
  TrainFront,
} from "lucide-react";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Fragment, useMemo, useState, type ReactNode } from "react";
import { useTrip } from "@/components/trip/TripContext";
import { DayWeather } from "@/components/weather/DayWeather";
import { hopText } from "@/components/plan/hop-text";
import { BrokenLeg, LegRow } from "@/components/plan/LegRow";
import { StopCard, type DragHandle } from "@/components/plan/StopCard";
import {
  dayCity,
  setStartsFromDevice,
  startsFromDevice,
  stopTitle,
} from "@/components/plan/plan-utils";
import { TransitCredit, TravelSheet } from "@/components/plan/TravelSheet";
import { useHopTimes } from "@/hooks/use-hop-times";
import { buildDayChain, type ChainLeg, type RoutePoint } from "@/lib/day-route";
import { countryName } from "@/lib/countries";
import { carWord, dayTotals, hopsOf, spentBefore } from "@/lib/day-travel";
import { requestDeviceLocation, useDeviceLocation } from "@/lib/device-location";
import { mapLinks } from "@/lib/map-links";
import type { Day, Destination, Place, Ride, Stop } from "@/lib/model";
import { formatKm, nearestLocation } from "@/lib/places";
import { minutesText, wayFor, type Hop } from "@/lib/travel";
import { dateIn, savedForecast } from "@/lib/weather";

const DEVICE = "__device__";

export function DayView({
  day,
  heading,
  dayLabels,
  onEditDay,
  onAddStop,
  onEditStop,
  onComments,
  draggingId,
}: {
  day: Day;
  heading: string;
  dayLabels: Map<string, string>;
  onEditDay: () => void;
  onAddStop: () => void;
  onEditStop: (stop: Stop) => void;
  onComments: (stop: Stop, title: string) => void;
  /** The stop being dragged anywhere on the Plan screen, if any. */
  draggingId: string | null;
}) {
  const { trip, actions } = useTrip();
  const canEdit = trip.canEdit;
  const [fromDevice, setFromDevice] = useState(() => startsFromDevice(day.id));
  const [deviceDayId, setDeviceDayId] = useState(day.id);
  if (deviceDayId !== day.id) {
    setDeviceDayId(day.id);
    setFromDevice(startsFromDevice(day.id));
  }
  const device = useDeviceLocation();

  const placesById = useMemo(
    () => new Map(trip.places.map((p) => [p.id, p] as [string, Place])),
    [trip.places],
  );
  const stops = useMemo(() => trip.stops.filter((s) => s.dayId === day.id), [trip.stops, day.id]);
  const startPlace = day.startPlaceId ? placesById.get(day.startPlaceId) : undefined;

  let start: RoutePoint | null = null;
  if (fromDevice) {
    const coords = device.anchor ?? device.coords;
    start = coords ? { coords, label: "My location" } : null;
  } else if (startPlace) {
    const location = nearestLocation(startPlace, null);
    start = location.coords ? { coords: location.coords, label: startPlace.name } : null;
  }

  const chain = useMemo(
    () => buildDayChain(stops, placesById, start, { skipDoneFromStart: fromDevice }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stops, placesById, start?.coords.lat, start?.coords.lng, fromDevice],
  );
  const legByStop = new Map<string, ChainLeg>(chain.legs.map((l) => [l.toStopId, l]));
  const locationByStop = new Map(
    chain.entries
      .filter((e) => e.kind === "stop")
      .map((e) => [e.stopId, e.kind === "stop" ? e.location : null]),
  );
  // A forecast names its city's time zone; hops made before it arrived only had a guess.
  const zones = trip.destinations
    .map(({ lat, lng }) => lat !== null && lng !== null && savedForecast(lat, lng)?.timeZone)
    .join();
  const hops = useMemo(
    () =>
      hopsOf(chain.legs, {
        day,
        stops,
        places: placesById,
        destinations: trip.destinations,
        fromDevice,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chain.legs, day, stops, placesById, trip.destinations, fromDevice, zones],
  );
  const hopByStop = new Map(hops.map((hop) => [hop.toStopId, hop]));
  // A trip saved on this device before days had this setting has none.
  const prefs = { limitKm: trip.prefs.walkLimitKm, ride: day.ride ?? null };
  const { timesOf, load, attempt } = useHopTimes(hops, prefs);
  const wayOf = (hop: Hop) => wayFor(hop, timesOf(hop), prefs);
  const totals = dayTotals(hops, wayOf);
  const spent = spentBefore(hops, stops, wayOf);
  const [openStopId, setOpenStopId] = useState<string | null>(null);
  const openHop = (openStopId && hopByStop.get(openStopId)) || null;
  // Also on the way home after midnight, when the day in the plan was yesterday.
  const isToday = (hop: Hop) =>
    hop.dayDate !== null && !hop.past && hop.dayDate <= dateIn(hop.zone);

  // Never another city's weather: a day without a city shows none, unless there's only one.
  const weatherAt =
    trip.destinations.find((d) => d.id === day.destinationId) ??
    (trip.destinations.length === 1 ? trip.destinations[0] : undefined);

  // Places that make sense as a starting point come first.
  const startOptions = [...trip.places].sort(
    (a, b) =>
      Number(!["stay", "transport"].includes(a.category)) -
        Number(!["stay", "transport"].includes(b.category)) || a.name.localeCompare(b.name),
  );

  function chooseStart(value: string) {
    if (value === DEVICE) {
      setStartsFromDevice(day.id, true);
      setFromDevice(true);
      if (device.status !== "ok") void requestDeviceLocation();
      return;
    }
    setStartsFromDevice(day.id, false);
    setFromDevice(false);
    if (canEdit) actions.updateDay(day.id, { startPlaceId: value || null });
  }

  let placeNumber = 0;
  const comments = trip.comments;

  return (
    <section aria-labelledby={`day-${day.id}`} className="min-w-0">
      <header className="rounded-2xl border border-border bg-card p-4 shadow-card">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 id={`day-${day.id}`} className="font-display text-xl font-semibold leading-tight">
              {heading}
            </h2>
            {day.label && <p className="text-sm text-muted-foreground">{day.label}</p>}
            {day.date && weatherAt && <DayWeather date={day.date} destination={weatherAt} />}
          </div>
          {canEdit && (
            <button
              onClick={onEditDay}
              aria-label="Edit day"
              className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground"
            >
              <Pencil className="size-4" aria-hidden />
            </button>
          )}
        </div>

        <label className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
            <MapPin className="size-4" aria-hidden /> Start from
          </span>
          <select
            value={fromDevice ? DEVICE : (day.startPlaceId ?? "")}
            onChange={(e) => chooseStart(e.target.value)}
            className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm"
          >
            {/* Viewers can't change the shared start, only use their own location instead. */}
            {(canEdit || !startPlace) && <option value="">No starting point</option>}
            <option value={DEVICE}>My location (this phone only)</option>
            {canEdit &&
              startOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            {!canEdit && startPlace && <option value={startPlace.id}>{startPlace.name}</option>}
          </select>
        </label>
        {fromDevice && device.status !== "ok" && (
          <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
            <LocateFixed className="size-3.5" aria-hidden />
            {device.status === "denied"
              ? "Location is turned off for this site, so routes start at the first stop."
              : device.status === "pending"
                ? "Finding you…"
                : "Share your location to measure the first leg."}
            {device.status !== "pending" && device.status !== "denied" && (
              <button
                className="font-semibold text-primary underline"
                onClick={() => void requestDeviceLocation()}
              >
                Share location
              </button>
            )}
          </p>
        )}

        {hops.length > 0 && (canEdit || day.ride) && (
          <RidePicker
            key={day.id}
            value={day.ride ?? null}
            canEdit={canEdit}
            city={dayCity(day, trip.destinations)}
            wider={sameCountry(day, trip.days, trip.destinations, dateIn(hops[0]!.zone))}
            onChange={(ride, days) => days.forEach((d) => actions.updateDay(d.id, { ride }))}
            day={day}
          />
        )}

        {hops.length > 0 && (
          <p
            className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
            aria-live="polite"
          >
            {totals.ready ? (
              <>
                {totals.time.high > 0 && (
                  <span className="font-semibold text-foreground">
                    {totals.partial ? "At least " : "About "}
                    {minutesText(
                      totals.partial
                        ? { low: totals.time.low, high: totals.time.low }
                        : totals.time,
                    )}{" "}
                    on the way
                  </span>
                )}
                {totals.walkKm > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Footprints className="size-3.5" aria-hidden />
                    {totals.moreWalking && "At least "}
                    {formatKm(totals.walkKm)} on foot
                  </span>
                )}
                {totals.transit > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <TrainFront className="size-3.5" aria-hidden />
                    {totals.transit} by public transport
                  </span>
                )}
                {totals.drives > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <CarTaxiFront className="size-3.5" aria-hidden />
                    {totals.drives} by car
                  </span>
                )}
                {totals.open > 0 && (
                  <span>
                    {totals.open} to choose
                    {totals.open > 1 && canEdit && !day.ride && ": tap each, or set one way above"}
                  </span>
                )}
              </>
            ) : (
              <span>Adding up the day…</span>
            )}
          </p>
        )}
      </header>

      <SortableContext items={stops.map((s) => s.id)} strategy={verticalListSortingStrategy}>
        <ol className="mt-4 space-y-0">
          {stops.length === 0 && (
            <li className="rounded-2xl border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">
              Nothing planned for this day yet.
            </li>
          )}
          {stops.map((stop, index) => {
            const place = stop.placeId ? placesById.get(stop.placeId) : undefined;
            const isPlace = stop.kind === "place" && !!stop.placeId;
            if (isPlace) placeNumber += 1;
            // Read now: the card renders later, after the count has moved on.
            const number = isPlace ? placeNumber : null;
            const leg = legByStop.get(stop.id);
            const hop = hopByStop.get(stop.id);
            const way = hop && wayOf(hop);
            return (
              <Fragment key={stop.id}>
                {leg && (
                  // Legs follow the saved order, so they fade out while a stop is dragged.
                  // They keep their space, so the cards don't jump.
                  <li aria-label="Getting there" className={draggingId ? "invisible" : undefined}>
                    {"broken" in leg && <BrokenLeg broken={leg.broken} />}
                    {hop && way && (
                      <LegRow
                        text={hopText(hop, way, timesOf(hop), {
                          car: carWord(hop.countryCode),
                          done: stop.done,
                          limitKm: prefs.limitKm,
                          canSave: canEdit && !hop.fromHere,
                          spent: spent.get(stop.id) ?? 0,
                        })}
                        mode={way.mode}
                        loading={way.loading}
                        to={hop.to.label}
                        link={
                          mapLinks({
                            countryCode: hop.countryCode,
                            city: dayCity(day, trip.destinations),
                            from: hop.from,
                            to: hop.to,
                            mode: way.mode ?? "transit",
                            fromHere: hop.fromHere || isToday(hop),
                          })[0]!
                        }
                        onOpen={() => setOpenStopId(stop.id)}
                      />
                    )}
                  </li>
                )}
                <SortableStop
                  id={stop.id}
                  disabled={!canEdit || stops.length < 2}
                  className={leg ? "" : index > 0 ? "pt-3" : ""}
                >
                  {(handle) => (
                    <StopCard
                      stop={stop}
                      number={number}
                      place={place}
                      location={locationByStop.get(stop.id) ?? null}
                      days={trip.days}
                      dayLabels={dayLabels}
                      isFirst={index === 0}
                      isLast={index === stops.length - 1}
                      commentCount={comments.filter((c) => c.stopId === stop.id).length}
                      onEdit={() => onEditStop(stop)}
                      onComments={() => onComments(stop, stopTitle(stop, place))}
                      dragHandle={handle}
                    />
                  )}
                </SortableStop>
              </Fragment>
            );
          })}
        </ol>
      </SortableContext>

      {hops.map(wayOf).some((way) => way.route || way.lines) && (
        <p className="mt-3 text-xs text-muted-foreground">
          <TransitCredit />
        </p>
      )}

      <TravelSheet
        hop={openHop}
        city={dayCity(day, trip.destinations)}
        car={carWord(openHop?.countryCode)}
        limitKm={prefs.limitKm}
        ride={prefs.ride}
        canEdit={canEdit}
        timesOf={timesOf}
        load={load}
        attempt={attempt}
        onChoose={(travel) => openStopId && actions.updateStop(openStopId, { travel })}
        onSetTime={(time) => openStopId && actions.updateStop(openStopId, { time })}
        onClose={() => setOpenStopId(null)}
      />

      {canEdit && (
        <button
          onClick={onAddStop}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/60 font-semibold"
        >
          <Plus className="size-4" aria-hidden /> Add a stop
        </button>
      )}
    </section>
  );
}

/**
 * The trip's other days in the same country, and what to call them: a rental car covers them all.
 * Days that are over stay as they were.
 */
function sameCountry(day: Day, days: Day[], destinations: Destination[], today: string) {
  const countries = new Set(destinations.map((d) => d.countryCode));
  const countryOf = (d: Day) =>
    destinations.find(({ id }) => id === d.destinationId)?.countryCode ??
    (countries.size === 1 ? [...countries][0] : undefined);
  const country = countryOf(day);
  return {
    days: days.filter(
      (d) =>
        d.id !== day.id && !!country && countryOf(d) === country && !(d.date && d.date < today),
    ),
    name: country && countries.size > 1 ? countryName(country) : null,
  };
}

/** What the day takes when it's too far to walk, for a rental car or a rail pass. */
function RidePicker({
  day,
  value,
  canEdit,
  city,
  wider,
  onChange,
}: {
  day: Day;
  value: Ride | null;
  canEdit: boolean;
  city: string | null;
  /** The other days in the same country. */
  wider: { days: Day[]; name: string | null };
  onChange: (ride: Ride | null, days: Day[]) => void;
}) {
  // Offered right after a change, not for good: days may differ on purpose.
  const [changed, setChanged] = useState(false);
  const differ = wider.days.filter((d) => (d.ride ?? null) !== value);
  const here = differ.filter((d) => d.destinationId === day.destinationId);
  const offers = [
    { days: city ? here : [], place: city },
    // Nothing more to offer when the country's other days are all in this city.
    { days: !city || differ.length > here.length ? differ : [], place: wider.name },
  ].filter((offer) => offer.days.length > 0);
  return (
    <div className="mt-2">
      <label className="flex flex-wrap items-center gap-2 text-sm">
        <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground">
          <RouteIcon className="size-4" aria-hidden /> If it&apos;s far
        </span>
        <select
          value={value ?? ""}
          disabled={!canEdit}
          onChange={(e) => {
            onChange((e.target.value || null) as Ride | null, [day]);
            setChanged(true);
          }}
          className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm"
        >
          <option value="">Suggest the best way</option>
          <option value="transit">Go by public transport</option>
          <option value="drive">Go by car or taxi</option>
        </select>
      </label>
      {changed && offers.length > 0 && (
        <div className="flex flex-col items-start">
          {offers.map(({ days, place }) => (
            <button
              key={days.length}
              type="button"
              onClick={() => onChange(value, days)}
              className="min-h-11 text-left text-sm font-semibold text-primary underline underline-offset-4"
            >
              Do the same on {days.length === 1 ? "the other day" : `the other ${days.length} days`}
              {place ? ` in ${place}` : " of the trip"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SortableStop({
  id,
  disabled,
  className,
  children,
}: {
  id: string;
  disabled: boolean;
  className: string;
  children: (handle: DragHandle | null) => ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
    over,
  } = useSortable({ id, disabled });
  // Over a day in the day list, the stop is leaving this day: keep the list as it is.
  const overDay = over ? String(over.id).startsWith("day:") : false;
  return (
    <li
      ref={setNodeRef}
      // Translate only: stops differ in height, and scaling would stretch the card.
      style={{ transform: overDay ? undefined : CSS.Translate.toString(transform), transition }}
      // The card left behind fades; a small copy follows the pointer (see the Plan screen).
      className={`${className} ${isDragging ? "opacity-40" : ""}`}
    >
      {children(
        disabled ? null : { ref: setActivatorNodeRef, props: { ...attributes, ...listeners } },
      )}
    </li>
  );
}
