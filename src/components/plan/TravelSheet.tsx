/**
 * The ways to get from one stop to the next, side by side: on foot, by public transport and by
 * car, each with its time. Editors pick one for everyone; viewers can look.
 */
import { Check, Loader2, Map as MapIcon, Star } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ExternalLink } from "@/components/ExternalLink";
import { LazyRouteMap } from "@/components/map/LazyTripMap";
import { modeLabel, whenText, type CarWord } from "@/components/plan/hop-text";
import { MODE_ICONS } from "@/components/plan/LegRow";
import { shortDate } from "@/components/plan/plan-utils";
import { RouteSigns, RouteSteps } from "@/components/plan/RouteSteps";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { hopKey, type LoadOptions } from "@/hooks/use-hop-times";
import { mapLinks } from "@/lib/map-links";
import {
  roundPoint,
  TRAVEL_MODES,
  type Ride,
  type TravelChoice,
  type TravelMode,
} from "@/lib/model";
import { distanceKm, formatKm, grabBookingUrl } from "@/lib/places";
import {
  findRoute,
  missingFrom,
  TRANSIT_SOURCES_URL,
  type Timetable,
  type TransitRoute,
} from "@/lib/transit";
import {
  bestRoute,
  changesText,
  dateAt,
  easiest,
  FLIGHT_KM,
  minutesText,
  planFor,
  routeLines,
  slackOf,
  isRare,
  wayBy,
  wayFor,
  type Hop,
  type HopTimes,
  type Way,
} from "@/lib/travel";
import { cn } from "@/lib/utils";

interface Props {
  hop: Hop | null;
  city: string | null;
  car: CarWord;
  limitKm: number;
  ride: Ride | null;
  canEdit: boolean;
  /** The answers so far, shared with the plan behind the sheet. */
  timesOf: (hop: Hop) => HopTimes;
  load: (hop: Hop, options: LoadOptions) => void;
  /** Goes up when it's time to ask again. */
  attempt: number;
  onChoose: (travel: TravelChoice | null) => void;
  onSetTime: (time: string) => void;
  onClose: () => void;
}

export function TravelSheet({ hop, onClose, ...rest }: Props) {
  // Keeps showing its hop while it slides away.
  const [shown, setShown] = useState(hop);
  if (hop && hop !== shown) setShown(hop);
  return (
    <Sheet open={!!hop} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto flex max-h-[90svh] max-w-xl flex-col gap-3 rounded-t-3xl px-0 pb-safe"
      >
        {shown && (
          <>
            <SheetHeader className="px-6 pr-12">
              <SheetTitle className="break-words">To {shown.to.label}</SheetTitle>
              <SheetDescription className="break-words">From {shown.from.label}</SheetDescription>
            </SheetHeader>
            <Ways key={`${shown.toStopId}`} hop={shown} onClose={onClose} {...rest} />
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Ways({
  hop: planned,
  city,
  car,
  limitKm,
  ride,
  canEdit,
  timesOf,
  load,
  attempt,
  onChoose,
  onSetTime,
  onClose,
}: Omit<Props, "hop"> & { hop: Hop }) {
  // Trying out another time changes nothing in the plan until it's saved. Untouched, the sheet
  // follows the plan, also when somebody else changes it.
  const [draft, setDraft] = useState<Hop["when"] | null>(null);
  const [tried, setTried] = useState<Hop["when"] | null>(null);
  useEffect(() => {
    // A time field changes with every digit; ask once it has settled.
    const timer = setTimeout(() => setTried(draft), 500);
    return () => clearTimeout(timer);
  }, [draft]);
  const when = tried ?? planned.when;
  const hop = useMemo(
    // Another time may be on the other side of midnight.
    () => (tried ? { ...planned, when: tried, date: dateAt(planned, tried.time) } : planned),
    [planned, tried],
  );

  const key = hopKey(hop);
  const doneAttempt = useRef(attempt);
  useEffect(() => {
    load(hop, { all: true, again: doneAttempt.current !== attempt });
    doneAttempt.current = attempt;
    // `key` holds everything the answers depend on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt, load]);

  const times = timesOf(hop);
  const { choice } = hop;
  const suggestion = wayFor({ ...hop, choice: null }, times, { limitKm, ride });
  const inPlan = wayFor(hop, times, { limitKm, ride });

  // The open tab holds still: it only moves to the suggestion while nobody has touched a tab.
  const [picked, setPicked] = useState<TravelMode | null>(null);
  const [settled, setSettled] = useState<TravelMode | null>(null);
  if (!inPlan.loading && inPlan.mode && inPlan.mode !== settled) setSettled(inPlan.mode);
  const mode = picked ?? settled ?? "transit";
  const undecided = !picked && !settled && inPlan.loading;

  const routes = times.timetable?.routes ?? [];
  const [tapped, setTapped] = useState<string | null>(null);
  const best = bestRoute(hop, times.timetable, limitKm);
  const named = (name: string | null | undefined) => routes.find((r) => r.key === name);
  const planRoute = choice?.route
    ? findRoute(routes, { route: choice.route, lines: choice.lines })
    : null;
  const route = named(tapped) ?? planRoute ?? best;
  const canSave = canEdit && !hop.fromHere;

  // Minutes somebody types, for the way they're looking at: a train's never end up on the car.
  const typedFor = (m: TravelMode) =>
    choice?.mode === m && !choice.route ? choice.minutes : undefined;
  const [typing, setTyping] = useState<Partial<Record<TravelMode, string>>>({});
  const typed = typing[mode] ?? "";
  const own =
    /^\d+$/.test(typed) && Number(typed) >= 1 && Number(typed) <= 1440 ? Number(typed) : null;
  const unclear = typed !== "" && own === null;
  // Emptying the field takes saved minutes out again; tapping a route replaces them.
  const isEmptied = (m: TravelMode) =>
    typing[m] === "" && typedFor(m) !== undefined && !(m === "transit" && tapped);
  const emptied = isEmptied(mode) ? typedFor(mode) : undefined;

  function choose(extra: Pick<TravelChoice, "route" | "lines" | "minutes"> = {}) {
    onChoose({
      mode,
      from: roundPoint(hop.from.coords),
      to: roundPoint(hop.to.coords),
      ...extra,
    });
    onClose();
  }

  function save() {
    if (unclear || undecided) return;
    if (own !== null) return choose({ minutes: own });
    if (emptied !== undefined) return choose();
    if (chosen) return onClose();
    if (mode !== "transit" || !route) return choose();
    // Its minutes at the planned time, not at one somebody is only trying out.
    const lines = routeLines(route);
    const atPlanned = findRoute(timesOf(planned).timetable?.routes ?? [], {
      route: route.key,
      lines,
    });
    choose({
      route: route.key,
      lines: lines.slice(0, 200),
      minutes: (atPlanned ?? route).minutes,
    });
  }

  if (distanceKm(hop.from.coords, hop.to.coords) > FLIGHT_KM)
    return (
      <p className="px-6 pb-6 text-sm text-muted-foreground">
        That&apos;s too far for a train or a car to be worth comparing.
        {!hop.noted && " Add your flight to the day as a note, with its time."}
      </p>
    );

  const wayOf = (m: TravelMode): Pick<Way, "time" | "route" | "exact" | "loading"> => {
    const minutes = (m === "transit" && tapped) || isEmptied(m) ? undefined : typedFor(m);
    if (minutes !== undefined)
      return { time: { low: minutes, high: minutes }, route: null, exact: false, loading: false };
    const way = wayBy(m, hop, times, limitKm);
    if (m === "transit" && route)
      return { ...way, route, time: { low: route.minutes, high: route.minutes } };
    // The timetable isn't at hand, but the chosen route's minutes are.
    return !way.time && inPlan.time && m === choice?.mode && !isEmptied(m)
      ? { ...way, time: inPlan.time, loading: false }
      : way;
  };
  const shown = wayOf(mode);
  // The chosen route isn't among what runs at this time.
  const lost =
    !!choice?.route && !!times.timetable && !planRoute && !hop.past
      ? (choice.lines ?? "The route in the plan")
      : null;
  // No clock times where they'd be somebody's guess: the plan has no time here, the chosen route
  // isn't in the timetable, or the two places' clocks differ.
  const clockless =
    when.guess ||
    hop.clocksDiffer ||
    (mode === "transit" && (times.timetable?.standIn || (lost && !route)));
  const headline = clockless ? null : whenText(when, mode, shown);
  // Offered once they've said when they leave: the plan only knows when they get to the stop before.
  const there =
    draft && draft === tried && shown.time && !isRare(shown) && !clockless
      ? when.arrive
        ? when.time
        : planFor(when.time, mode, shown.time, slackOf(shown))
      : null;
  const chosen =
    choice?.mode === mode &&
    (mode !== "transit" || (choice.route && route ? planRoute === route : !tapped));
  // A route found at another time than the plan's may not run at the plan's.
  const plannedRoutes = tried && !hop.past ? timesOf(planned).timetable : null;
  const onlyThen =
    mode === "transit" &&
    !!route &&
    !!planned.time &&
    !!plannedRoutes &&
    !findRoute(plannedRoutes.routes, { route: route.key, lines: routeLines(route) });
  const links = mapLinks({
    countryCode: hop.countryCode,
    city,
    from: hop.from,
    to: hop.to,
    mode,
    fromHere: hop.fromHere,
  });

  return (
    <Tabs
      value={mode}
      onValueChange={(value) => setPicked(value as TravelMode)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pt-1 pb-4">
        {!hop.past && (
          <div className="space-y-1">
            <WhenPicker when={draft ?? planned.when} onChange={setDraft} />
            {(draft ?? planned.when).guess && (
              <p className="text-xs text-muted-foreground">
                These stops have no time yet, so this is only about when you may go.
              </p>
            )}
          </div>
        )}

        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-2xl p-1">
          {TRAVEL_MODES.map((m) => {
            const Icon = MODE_ICONS[m];
            const { time: known, loading } = wayOf(m);
            const by = suggestion.mode === m && !suggestion.lost;
            return (
              <TabsTrigger
                key={m}
                value={m}
                // Also when it's the open one already: then it stays open.
                onClick={() => setPicked(m)}
                className="flex min-h-20 min-w-0 flex-col items-center justify-start gap-0.5 rounded-xl px-1 py-2 whitespace-normal"
              >
                <Icon className="size-5" aria-hidden />
                <span className="text-xs leading-tight">{modeLabel(m, car)}</span>
                <span className="text-sm leading-tight font-bold text-foreground tabular-nums">
                  {known ? (
                    minutesText(known)
                  ) : loading ? (
                    <Loader2 className="size-4 motion-safe:animate-spin" aria-label="Working out" />
                  ) : (
                    <span className="font-medium text-muted-foreground">Not known</span>
                  )}
                </span>
                {by && (
                  <span className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-accent px-1.5 text-[11px] leading-4 font-semibold text-accent-foreground">
                    <Star className="size-2.5 fill-current" aria-hidden /> Suggested
                  </span>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {TRAVEL_MODES.map((m) => (
          <TabsContent key={m} value={m} className="mt-0 space-y-3">
            {headline && !hop.past && (
              <p className="flex flex-wrap items-center gap-x-3">
                <span className="font-display text-lg font-semibold">{headline}</span>
                {canSave && there && there !== planned.time && (
                  <button
                    type="button"
                    onClick={() => onSetTime(there)}
                    className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4"
                  >
                    Plan to be there at {there}
                  </button>
                )}
              </p>
            )}
            {hop.clocksDiffer && !hop.past && (
              <Notice>
                The clocks differ between these two places, so check the times in {links[0]!.app}{" "}
                before you go.
              </Notice>
            )}
            {onlyThen && (
              <Notice>
                This route isn&apos;t among the ways found for {planned.time}, the time in the plan.
              </Notice>
            )}
            {suggestion.mode === m && suggestion.reason && (
              <p className="flex items-start gap-1.5 text-sm font-medium">
                <Star className="mt-0.5 size-4 shrink-0 text-clay" aria-hidden />
                {suggestion.reason}
              </p>
            )}
            {m === "transit" ? (
              <Transit
                hop={hop}
                timetable={times.timetable}
                route={route}
                best={best}
                easiestKey={easiest(routes, limitKm)?.key ?? null}
                lost={lost}
                canSave={canSave}
                onRoute={(name) => {
                  setPicked("transit");
                  setTapped(name);
                  setTyping((all) => ({ ...all, transit: "" }));
                }}
                onRetry={() => load(hop, { all: true, again: true })}
                app={links[0]!.app}
              />
            ) : (
              <Simple
                hop={hop}
                mode={m}
                way={wayBy(m, hop, times, limitKm)}
                typed={typedFor(m) !== undefined && !isEmptied(m)}
                limitKm={limitKm}
              />
            )}
            <div className="flex flex-wrap gap-2">
              {links.map((link) => (
                <ExternalLink key={link.app} href={link.url}>
                  Open in {link.app}
                </ExternalLink>
              ))}
              {m === "drive" && car === "Grab" && (
                <ExternalLink href={grabBookingUrl(hop.to.coords)}>Book a Grab</ExternalLink>
              )}
            </div>
            {canSave && (
              <OwnMinutes
                text={typing[m] ?? String(typedFor(m) ?? "")}
                open={m === "transit" && !route && !shown.loading}
                unclear={m === mode && unclear}
                // Typing holds the sheet still, as a tap on a tab does.
                onOpen={() => setPicked(m)}
                onText={(text) => {
                  setPicked(m);
                  setTyping((all) => ({ ...all, [m]: text }));
                }}
                onSave={save}
              />
            )}
          </TabsContent>
        ))}
      </div>

      {hop.fromHere ? (
        <p className="border-t border-border px-6 py-3 text-sm text-muted-foreground">
          This starts from where you are, so nothing is saved in the plan.
        </p>
      ) : (
        canEdit && (
          <div className="flex flex-wrap gap-2 border-t border-border px-6 pt-3 pb-2">
            {choice && (
              <button
                type="button"
                onClick={() => {
                  onChoose(null);
                  onClose();
                }}
                className="min-h-11 flex-1 basis-40 rounded-xl border border-border bg-card px-3 font-semibold"
              >
                Use the suggestion
              </button>
            )}
            <button
              type="button"
              onClick={save}
              disabled={undecided || unclear}
              className="inline-flex min-h-11 flex-1 basis-40 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 font-semibold text-primary-foreground disabled:opacity-50"
            >
              {own === null && emptied === undefined && chosen && (
                <Check className="size-4" aria-hidden />
              )}
              {own !== null
                ? `Save ${minutesText({ low: own, high: own })}`
                : emptied !== undefined
                  ? `Remove the ${minutesText({ low: emptied, high: emptied })}`
                  : chosen
                    ? "In the plan"
                    : mode === "walk"
                      ? "Walk this one"
                      : mode === "transit"
                        ? route
                          ? "Take this route"
                          : "Take public transport"
                        : `Go by car or ${car}`}
            </button>
          </div>
        )
      )}
    </Tabs>
  );
}

function WhenPicker({
  when,
  onChange,
}: {
  when: Hop["when"];
  onChange: (when: Hop["when"]) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        aria-label="Leave at a time, or be there by it"
        value={when.arrive ? "arrive" : "leave"}
        onChange={(e) => onChange({ time: when.time, arrive: e.target.value === "arrive" })}
        className="h-11 rounded-xl border border-input bg-card px-3 text-sm font-medium"
      >
        <option value="leave">Leave at</option>
        <option value="arrive">Be there by</option>
      </select>
      <Input
        type="time"
        aria-label="Time"
        value={when.time}
        onChange={(e) => e.target.value && onChange({ time: e.target.value, arrive: when.arrive })}
        className="h-11 w-32 rounded-xl"
      />
    </div>
  );
}

function Simple({
  hop,
  mode,
  way: { km, loading },
  typed,
  limitKm,
}: {
  hop: Hop;
  mode: "walk" | "drive";
  way: Pick<Way, "km" | "loading">;
  /** Somebody typed how long it takes. */
  typed: boolean;
  limitKm: number;
}) {
  if (typed)
    return (
      <p className="text-sm text-muted-foreground">
        Time typed by a traveller{km !== null && `, for ${formatKm(km)}`}.
      </p>
    );
  if (loading)
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Working out the {mode === "walk" ? "walk" : "drive"}…
      </p>
    );
  if (km === null)
    return (
      <p className="text-sm text-muted-foreground">
        {mode === "walk" ? "The walk" : "The drive"} can&apos;t be worked out right now.
      </p>
    );
  if (mode === "walk")
    return (
      <p className="text-sm text-muted-foreground">
        {formatKm(km)} on foot
        {km > limitKm
          ? `, more than the ${formatKm(limitKm)} you'd walk`
          : `, within the ${formatKm(limitKm)} you'd walk`}
        .
      </p>
    );
  return (
    <p className="text-sm text-muted-foreground">
      {formatKm(km)} by road. A rough range for{" "}
      {hop.when.time >= "22:00" ? "late traffic" : "usual traffic"}, with a few minutes to get a
      ride or park. Rush hour can take longer.
    </p>
  );
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function basis({ date, exact, standIn, roughWalks }: Timetable, travel: string | null): string {
  const walks = roughWalks ? " Walks to and from the stops are measured in a straight line." : "";
  if (exact) return `Timetable for ${shortDate(date)}.${walks}`;
  if (standIn && travel)
    return `The timetable for ${shortDate(travel)} has no trains here, so this is from ${shortDate(date)}. Check that they run before you count on it.${walks}`;
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const typical = travel ? `A typical ${WEEKDAYS[day]}` : "A typical weekday";
  return `${typical}, from the ${shortDate(date)} timetable. Check again in the week before you go.${walks}`;
}

function Transit({
  hop,
  timetable,
  route,
  best,
  easiestKey,
  lost,
  canSave,
  onRoute,
  onRetry,
  app,
}: {
  hop: Hop;
  timetable: Timetable | null | undefined;
  route: TransitRoute | null;
  /** The one to suggest: the easiest, unless that doesn't fit the plan's times. */
  best: TransitRoute | null;
  easiestKey: string | null;
  /** The lines of the route in the plan, when they weren't found for this time. */
  lost: string | null;
  canSave: boolean;
  onRoute: (key: string) => void;
  onRetry: () => void;
  app: string;
}) {
  const [mapped, setMapped] = useState(false);
  if (hop.timetabled && timetable === undefined)
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden /> Looking up trains and
        buses…
      </p>
    );
  if (!timetable || !route) {
    const add = canSave ? ", then add its minutes here so the plan adds up" : "";
    const unreached = hop.timetabled && !timetable && !hop.past;
    const none = !hop.timetabled
      ? `Wayfare has no timetable for this country. Look the way up in ${app}${add}.`
      : !timetable
        ? hop.past
          ? "This day is over, so Wayfare doesn't look up trains and buses for it."
          : "The timetable service can't be reached right now."
        : timetable.why === "late"
          ? `Nothing seems to run around ${hop.when.time}. Check in ${app} before you count on it.`
          : timetable.why === "slower-than-walking"
            ? "Going by train or bus here is no quicker than walking all the way."
            : `Wayfare found no timetable for this way. There may still be one: look in ${app}${add}.`;
    return (
      <Notice>
        {none}
        {unreached && <TryAgain onRetry={onRetry} />}
      </Notice>
    );
  }
  const missing = missingFrom(hop.gap, timetable.routes);
  // Over a border it wouldn't be clear whose clock they're on.
  const clock = timetable.exact && !hop.clocksDiffer;
  return (
    <div className="space-y-3">
      {timetable.stale && !hop.past && (
        <Notice>
          The timetable service can&apos;t be reached right now, so this is an older answer.
          <TryAgain onRetry={onRetry} />
        </Notice>
      )}
      {lost && (
        <Notice>
          {lost} isn&apos;t among the ways found for {hop.when.time}. It may still run: compare in{" "}
          {app}, or take one of these.
        </Notice>
      )}
      <ul className="space-y-2" aria-label="Routes">
        {timetable.routes.map((r) => {
          const open = r.key === route.key;
          return (
            <li
              key={r.key}
              className={cn(
                "rounded-2xl border bg-card",
                open ? "border-primary" : "border-border",
              )}
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => onRoute(r.key)}
                className="flex min-h-11 w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left"
              >
                <span className="min-w-0 flex-1 space-y-1">
                  <RouteSigns route={r} />
                  <span className="block text-xs text-muted-foreground">
                    {[
                      changesText(r.changes),
                      `${r.walkMinutes} min on foot`,
                      timetable.routes.length > 1 &&
                        (r.key === easiestKey
                          ? "easiest"
                          : r.key === best?.key && "fits your times"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold tabular-nums">
                    {minutesText({ low: r.minutes, high: r.minutes })}
                  </span>
                  {clock && (
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {r.leaves}–{r.arrives}
                    </span>
                  )}
                </span>
              </button>
              {open && (
                <div className="border-t border-border px-3 pt-3">
                  <RouteSteps route={r} destination={hop.to.label} clock={clock} />
                  {r.slack >= 20 && (
                    <p className="pb-3 text-sm font-medium text-clay">
                      It doesn&apos;t run often, so check the departure times.
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        aria-expanded={mapped}
        onClick={() => setMapped((on) => !on)}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"
      >
        <MapIcon className="size-4" aria-hidden /> {mapped ? "Hide the map" : "See it on the map"}
      </button>
      {mapped && (
        <div className="h-64 overflow-hidden rounded-2xl border border-border">
          <LazyRouteMap
            route={route}
            from={hop.from.coords}
            to={hop.to.coords}
            label={`The way to ${hop.to.label}`}
          />
        </div>
      )}
      {missing && (
        <Notice>
          These times leave out {missing}, which may well be faster. Compare in {app}.
        </Notice>
      )}
      <p className="text-xs text-muted-foreground">
        {basis(timetable, hop.date)} <TransitCredit />
      </p>
    </div>
  );
}

function TryAgain({ onRetry }: { onRetry: () => void }) {
  return (
    <button
      type="button"
      onClick={onRetry}
      className="ml-1 min-h-11 font-semibold text-primary underline underline-offset-4"
    >
      Try again
    </button>
  );
}

/** Transitous asks for this link wherever its times are shown. */
export function TransitCredit() {
  return (
    <>
      Times from{" "}
      <ExternalLink
        href={TRANSIT_SOURCES_URL}
        variant="plain"
        className="inline min-h-0 text-[length:inherit] underline [&>svg]:inline [&>svg]:size-3 [&>svg]:align-[-1px]"
      >
        Transitous
      </ExternalLink>
      , with OpenStreetMap data.
    </>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-secondary px-3 py-2.5 text-sm">{children}</p>;
}

/** For what a map app said, or a hotel's shuttle: minutes Wayfare can't know. */
function OwnMinutes({
  text,
  open,
  unclear,
  onOpen,
  onText,
  onSave,
}: {
  text: string;
  /** Nothing else is known, so the field is there from the start. */
  open: boolean;
  /** What's typed isn't a number of minutes. */
  unclear: boolean;
  onOpen: () => void;
  onText: (text: string) => void;
  onSave: () => void;
}) {
  const [opened, setOpened] = useState(false);
  if (!opened && !open && !text)
    return (
      <button
        type="button"
        onClick={() => {
          setOpened(true);
          onOpen();
        }}
        className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4"
      >
        Use my own time
      </button>
    );
  return (
    // The big button below saves it; so does the phone keyboard's own.
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <label className="flex items-center gap-2 text-sm">
        <span>Minutes it takes</span>
        <Input
          inputMode="numeric"
          autoFocus={opened}
          value={text}
          onChange={(e) => {
            setOpened(true);
            onText(e.target.value.trim());
          }}
          maxLength={4}
          className="h-11 w-20 rounded-xl"
          placeholder="35"
          aria-invalid={unclear}
          aria-describedby={unclear ? "minutes-hint" : undefined}
        />
      </label>
      {unclear && (
        <p id="minutes-hint" role="alert" className="mt-1 text-xs text-destructive">
          Only a number of minutes, from 1 to 1440.
        </p>
      )}
    </form>
  );
}
