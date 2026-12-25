/** A public transport route: its lines as coloured signs, and what to do step by step. */
import {
  Bus,
  CableCar,
  Footprints,
  Plane,
  Ship,
  TrainFront,
  TrainFrontTunnel,
  TramFront,
  type LucideIcon,
} from "lucide-react";
import { isRide, rideName, type RideStep, type TransitRoute, type Vehicle } from "@/lib/transit";
import { cn } from "@/lib/utils";

const ICONS: Record<Vehicle, LucideIcon> = {
  train: TrainFront,
  metro: TrainFrontTunnel,
  tram: TramFront,
  bus: Bus,
  ferry: Ship,
  "cable car": CableCar,
  plane: Plane,
};

/** Black or white, whichever reads better on a line's own colour. */
export function inkOn(colour: string): string {
  const part = (from: number) => {
    const value = parseInt(colour.slice(from, from + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * part(1) + 0.7152 * part(3) + 0.0722 * part(5);
  // Contrast with black and with white are equal at this lightness.
  return light > 0.179 ? "#000000" : "#ffffff";
}

function LineSign({ ride }: { ride: RideStep }) {
  const Icon = ICONS[ride.vehicle];
  return (
    <span
      className={cn(
        "inline-flex min-w-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold",
        !ride.colour && "bg-secondary text-secondary-foreground",
      )}
      style={ride.colour ? { backgroundColor: ride.colour, color: inkOn(ride.colour) } : undefined}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{ride.code ?? ride.name ?? ride.vehicle}</span>
    </span>
  );
}

/** "walk 6 · G · walk 14", as signs. */
export function RouteSigns({ route }: { route: TransitRoute }) {
  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {route.steps.map((step, i) =>
        isRide(step) ? (
          <LineSign key={i} ride={step} />
        ) : (
          <span
            key={i}
            className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground"
          >
            <Footprints className="size-3.5" aria-hidden />
            <span className="sr-only">Walk </span>
            {step.walk}
            <span className="sr-only"> minutes</span>
          </span>
        ),
      )}
    </span>
  );
}

const minutes = (n: number) => `${n} min`;

export function RouteSteps({
  route,
  destination,
  clock,
}: {
  route: TransitRoute;
  /** The place it ends at. */
  destination: string;
  /** Show departure times: only on a timetable for the day itself. */
  clock: boolean;
}) {
  return (
    <ol className="space-y-0">
      {route.steps.map((step, i) => {
        const last = i === route.steps.length - 1;
        const colour = isRide(step) ? step.colour : null;
        const before = route.steps[i - 1];
        return (
          <li key={i} className="flex gap-3">
            <span className="flex w-7 shrink-0 flex-col items-center" aria-hidden>
              <span
                className={cn(
                  "grid size-7 place-items-center rounded-full",
                  colour ? "" : "bg-secondary text-secondary-foreground",
                )}
                style={colour ? { backgroundColor: colour, color: inkOn(colour) } : undefined}
              >
                <StepIcon vehicle={isRide(step) ? step.vehicle : null} />
              </span>
              {!last && (
                <span
                  className={cn(
                    "w-0 flex-1 border-l-2",
                    isRide(step) ? "border-solid" : "border-dotted",
                    !colour && "border-border",
                  )}
                  style={colour ? { borderColor: colour } : undefined}
                />
              )}
            </span>
            {isRide(step) ? (
              <div className="min-w-0 flex-1 pb-3">
                <p className="font-semibold">{rideName(step)}</p>
                <p className="text-sm text-muted-foreground">
                  {step.towards && !rideName(step).includes(step.towards) && (
                    <>towards {step.towards} · </>
                  )}
                  {minutes(step.minutes)}
                  {step.stops > 0 && `, ${step.stops} stop${step.stops === 1 ? "" : "s"}`}
                  {step.wait >= 2 && `, after about ${minutes(step.wait)} waiting`}
                </p>
                <p className="text-sm">
                  {clock && <span className="tabular-nums">{step.leaves} </span>}
                  {step.from}
                  <span aria-hidden> → </span>
                  <span className="sr-only"> to </span>
                  {clock && <span className="tabular-nums">{step.arrives} </span>}
                  {step.to}
                </p>
              </div>
            ) : (
              <p className="min-w-0 flex-1 pt-1 pb-3 text-sm">
                {before && isRide(before) && before.to === step.to
                  ? `Change at ${step.to}, ${minutes(step.walk)} on foot`
                  : `Walk ${minutes(step.walk)} to ${step.to ?? destination}`}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function StepIcon({ vehicle }: { vehicle: Vehicle | null }) {
  const Icon = vehicle ? ICONS[vehicle] : Footprints;
  return <Icon className="size-4" />;
}
