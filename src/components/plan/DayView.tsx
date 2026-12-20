import { Footprints, LocateFixed, MapPin, Pencil, Plus, CarTaxiFront } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { useTrip } from "@/components/trip/TripContext";
import { LegRow } from "@/components/plan/LegRow";
import { StopCard } from "@/components/plan/StopCard";
import { setStartsFromDevice, startsFromDevice } from "@/components/plan/plan-utils";
import { useDayTotals } from "@/components/plan/use-day-totals";
import { buildDayChain, type ChainLeg, type RoutePoint } from "@/lib/day-route";
import { requestDeviceLocation, useDeviceLocation } from "@/lib/device-location";
import type { Day, Place, Stop } from "@/lib/model";
import { GRAB_COUNTRIES, formatKm, nearestLocation } from "@/lib/places";

const DEVICE = "__device__";

export function DayView({
  day,
  heading,
  dayLabels,
  onEditDay,
  onAddStop,
  onEditStop,
  onComments,
}: {
  day: Day;
  heading: string;
  dayLabels: Map<string, string>;
  onEditDay: () => void;
  onAddStop: () => void;
  onEditStop: (stop: Stop) => void;
  onComments: (stop: Stop, title: string) => void;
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
  const totals = useDayTotals(chain.legs, trip.prefs.walkLimitKm);

  const destination =
    trip.destinations.find((d) => d.id === day.destinationId) ?? trip.destinations[0];
  const useGrab = destination ? GRAB_COUNTRIES.has(destination.countryCode) : false;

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

        {chain.legs.length > 0 && (
          <p
            className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"
            aria-live="polite"
          >
            {totals.ready ? (
              <>
                <span className="inline-flex items-center gap-1">
                  <Footprints className="size-3.5" aria-hidden /> {formatKm(totals.walkKm)} walking
                </span>
                <span className="inline-flex items-center gap-1">
                  <CarTaxiFront className="size-3.5" aria-hidden />
                  {totals.rides} {useGrab ? "Grab" : "taxi"} ride{totals.rides === 1 ? "" : "s"}
                </span>
                {totals.estimated > 0 && <span>· some legs are straight-line estimates</span>}
              </>
            ) : (
              <span>Adding up the day…</span>
            )}
          </p>
        )}
      </header>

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
          const leg = legByStop.get(stop.id);
          const title = isPlace ? (place?.name ?? "Removed place") : (stop.text ?? "Note");
          return (
            <Fragment key={stop.id}>
              {leg && (
                <li aria-label="Getting there">
                  <LegRow leg={leg} walkLimitKm={trip.prefs.walkLimitKm} useGrab={useGrab} />
                </li>
              )}
              <li className={leg ? "" : index > 0 ? "pt-3" : ""}>
                <StopCard
                  stop={stop}
                  number={isPlace ? placeNumber : null}
                  place={place}
                  location={locationByStop.get(stop.id) ?? null}
                  days={trip.days}
                  dayLabels={dayLabels}
                  isFirst={index === 0}
                  isLast={index === stops.length - 1}
                  commentCount={comments.filter((c) => c.stopId === stop.id).length}
                  onEdit={() => onEditStop(stop)}
                  onComments={() => onComments(stop, title)}
                />
              </li>
            </Fragment>
          );
        })}
      </ol>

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
