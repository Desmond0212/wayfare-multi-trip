/**
 * The ways to get from one stop to the next, side by side: on foot, by public transport and by
 * car, each with its time. Editors pick one for everyone; viewers can look.
 */
import { Check, Loader2, Map as MapIcon, Star } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import { useHopTimes } from "@/hooks/use-hop-times";
import { mapLinks } from "@/lib/map-links";
import {
  roundPoint,
  TRAVEL_MODES,
  type Ride,
  type TravelChoice,
  type TravelMode,
} from "@/lib/model";
import { distanceKm, formatKm, grabBookingUrl } from "@/lib/places";
import { missingFrom, TRANSIT_SOURCES_URL, type Timetable, type TransitRoute } from "@/lib/transit";
import {
  arriveAt,
  bestRoute,
  changesText,
  FLIGHT_KM,
  minutesText,
  wayBy,
  wayFor,
  type Hop,
} from "@/lib/travel";
import { cn } from "@/lib/utils";

interface Props {
  hop: Hop | null;
  city: string | null;
  car: CarWord;
  limitKm: number;
  ride: Ride | null;
  canEdit: boolean;
  /** Today is the day: directions start from where the traveller is. */
  today: boolean;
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
  today,
  onChoose,
  onSetTime,
  onClose,
}: Omit<Props, "hop"> & { hop: Hop }) {
  // Trying out another time changes nothing in the plan until it's saved.
  const [draft, setDraft] = useState(planned.when);
  const [when, setWhen] = useState(planned.when);
  useEffect(() => {
    // A time field changes with every digit; ask once it has settled.
    const timer = setTimeout(() => setWhen(draft), draft === planned.when ? 0 : 500);
    return () => clearTimeout(timer);
  }, [draft, planned.when]);

  const hop = useMemo(() => ({ ...planned, when }), [planned, when]);
  const { timesOf, retry } = useHopTimes([hop], { limitKm, ride }, true);
  const times = timesOf(hop);
  const suggestion = wayFor({ ...hop, choice: null }, times, { limitKm, ride });
  const inPlan = wayFor(hop, times, { limitKm, ride });
  const [picked, setPicked] = useState<TravelMode | null>(null);
  const mode = picked ?? inPlan.mode ?? "transit";

  const routes = times.timetable?.routes ?? [];
  const [routeKey, setRouteKey] = useState(planned.choice?.route ?? null);
  const best = bestRoute(times.timetable, limitKm);
  const route = routes.find((r) => r.key === routeKey) ?? best;
  const canSave = canEdit && !hop.fromHere;

  function choose(extra: Pick<TravelChoice, "route" | "minutes"> = {}) {
    onChoose({
      mode,
      from: roundPoint(hop.from.coords),
      to: roundPoint(hop.to.coords),
      ...extra,
    });
    onClose();
  }

  if (distanceKm(hop.from.coords, hop.to.coords) > FLIGHT_KM)
    return (
      <p className="px-6 pb-6 text-sm text-muted-foreground">
        That&apos;s too far for a train or a car to be worth comparing. Add your flight to the day
        as a note, with its time.
      </p>
    );

  const timeOf = (m: TravelMode) =>
    m === "transit" && route
      ? { low: route.minutes, high: route.minutes }
      : m === hop.choice?.mode && inPlan.typed
        ? inPlan.time
        : wayBy(m, hop, times, limitKm).time;
  const time = timeOf(mode);
  const there = time && (when.arrive ? when.time : arriveAt(when.time, time));
  const chosen =
    !!hop.choice &&
    hop.choice.mode === mode &&
    (mode !== "transit" || !hop.choice.route || !route || hop.choice.route === route.key);
  const links = mapLinks({
    countryCode: hop.countryCode,
    city,
    from: hop.from,
    to: hop.to,
    mode,
    fromHere: today || hop.fromHere,
  });

  return (
    <Tabs
      value={mode}
      onValueChange={(value) => setPicked(value as TravelMode)}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-4">
        {!hop.past && <WhenPicker when={draft} onChange={setDraft} />}

        <TabsList className="grid h-auto w-full grid-cols-3 gap-1 rounded-2xl p-1">
          {TRAVEL_MODES.map((m) => {
            const Icon = MODE_ICONS[m];
            const known = timeOf(m);
            const { loading } = wayBy(m, hop, times, limitKm);
            const by = suggestion.mode === m;
            return (
              <TabsTrigger
                key={m}
                value={m}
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
            {time && !hop.past && (
              <p className="flex flex-wrap items-center gap-x-3">
                <span className="font-display text-lg font-semibold">
                  {whenText(when, m, time)}
                </span>
                {canSave && there && there !== planned.time && draft === when && (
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
                bestKey={best?.key ?? null}
                onRoute={setRouteKey}
                onRetry={retry}
                app={links[0]!.app}
              />
            ) : (
              <Simple hop={hop} mode={m} km={wayBy(m, hop, times, limitKm).km} limitKm={limitKm} />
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
                key={hop.choice?.minutes ?? "none"}
                start={inPlan.typed && hop.choice?.mode === m ? hop.choice.minutes : undefined}
                open={m === "transit" && !route && times.timetable !== undefined}
                onSave={(own) => choose({ minutes: own })}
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
            {hop.choice && (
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
              onClick={() =>
                chosen
                  ? onClose()
                  : choose(
                      mode === "transit" && route
                        ? { route: route.key, minutes: route.minutes }
                        : {},
                    )
              }
              className="inline-flex min-h-11 flex-1 basis-40 items-center justify-center gap-1.5 rounded-xl bg-primary px-3 font-semibold text-primary-foreground"
            >
              {chosen && <Check className="size-4" aria-hidden />}
              {chosen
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
        onChange={(e) => onChange({ ...when, arrive: e.target.value === "arrive" })}
        className="h-11 rounded-xl border border-input bg-card px-3 text-sm font-medium"
      >
        <option value="leave">Leave at</option>
        <option value="arrive">Be there by</option>
      </select>
      <Input
        type="time"
        aria-label="Time"
        value={when.time}
        onChange={(e) => e.target.value && onChange({ ...when, time: e.target.value })}
        className="h-11 w-32 rounded-xl"
      />
    </div>
  );
}

function Simple({
  hop,
  mode,
  km,
  limitKm,
}: {
  hop: Hop;
  mode: "walk" | "drive";
  km: number | null;
  limitKm: number;
}) {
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

function basis({ date, exact }: Timetable, travel: string | null): string {
  if (exact) return `Timetable for ${shortDate(date)}.`;
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  const typical = travel ? `A typical ${WEEKDAYS[day]}` : "A typical weekday";
  return `${typical}, from the ${shortDate(date)} timetable. Check again in the week before you go.`;
}

function Transit({
  hop,
  timetable,
  route,
  bestKey,
  onRoute,
  onRetry,
  app,
}: {
  hop: Hop;
  timetable: Timetable | null | undefined;
  route: TransitRoute | null;
  bestKey: string | null;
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
    const none = !hop.timetabled
      ? `Wayfare has no timetable for this country. Look the way up in ${app}, then add its minutes here so the plan adds up.`
      : !timetable
        ? "The timetable service can't be reached right now."
        : timetable.why === "late"
          ? `Nothing seems to run around ${hop.when.time}. Check in ${app} before you count on it.`
          : timetable.why === "slower-than-walking"
            ? "Going by train or bus here is no quicker than walking all the way."
            : `Wayfare found no timetable for this way. There may still be one: look in ${app}, then add its minutes here.`;
    return (
      <Notice>
        {none}
        {hop.timetabled && !timetable && (
          <button
            type="button"
            onClick={onRetry}
            className="ml-1 min-h-11 font-semibold text-primary underline underline-offset-4"
          >
            Try again
          </button>
        )}
      </Notice>
    );
  }
  const missing = missingFrom(hop.gap, timetable.routes);
  return (
    <div className="space-y-3">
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
                      r.key === bestKey && timetable.routes.length > 1 && "easiest",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold tabular-nums">
                    {minutesText({ low: r.minutes, high: r.minutes })}
                  </span>
                  {timetable.exact && (
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {r.leaves}–{r.arrives}
                    </span>
                  )}
                </span>
              </button>
              {open && (
                <div className="border-t border-border px-3 pt-3">
                  <RouteSteps route={r} destination={hop.to.label} clock={timetable.exact} />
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
  start,
  open: startOpen,
  onSave,
}: {
  start: number | undefined;
  open: boolean;
  onSave: (minutes: number) => void;
}) {
  const [opened, setOpened] = useState(false);
  const [text, setText] = useState(start ? String(start) : "");
  const own = Number(text);
  const valid = /^\d+$/.test(text) && own >= 1 && own <= 1440;
  if (!opened && !startOpen && start === undefined)
    return (
      <button
        type="button"
        onClick={() => setOpened(true)}
        className="min-h-11 text-sm font-semibold text-primary underline underline-offset-4"
      >
        Use my own time
      </button>
    );
  return (
    <form
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) onSave(own);
      }}
    >
      <label className="flex items-center gap-2">
        <span>Minutes it takes</span>
        <Input
          inputMode="numeric"
          value={text}
          onChange={(e) => setText(e.target.value.trim())}
          maxLength={4}
          className="h-11 w-20 rounded-xl"
          placeholder="35"
        />
      </label>
      <button
        type="submit"
        disabled={!valid}
        className="min-h-11 rounded-xl border border-border bg-card px-4 font-semibold disabled:opacity-50"
      >
        Save
      </button>
    </form>
  );
}
