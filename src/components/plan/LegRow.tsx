/** One line between two stops: how to get there, how long it takes and when to leave. */
import {
  CarTaxiFront,
  ChevronRight,
  Footprints,
  Loader2,
  Navigation,
  TrainFront,
  TriangleAlert,
  Unlink,
  Waypoints,
} from "lucide-react";
import { ExternalLink } from "@/components/ExternalLink";
import type { HopText } from "@/components/plan/hop-text";
import type { ChainLeg } from "@/lib/day-route";
import type { MapLink } from "@/lib/map-links";
import type { TravelMode } from "@/lib/model";
import { cn } from "@/lib/utils";

export const MODE_ICONS = { walk: Footprints, transit: TrainFront, drive: CarTaxiFront };

/** A leg that leads nowhere: one of its ends has no pin. */
export function BrokenLeg({
  broken,
}: {
  broken: Extract<ChainLeg, { broken: unknown }>["broken"];
}) {
  return (
    <div className="ml-[13px] flex items-center gap-2 border-l-2 border-dashed border-border py-2 pl-4 text-xs text-muted-foreground">
      <Unlink className="size-3.5 shrink-0" aria-hidden />
      {broken === "unlocated-to"
        ? "No pin for this stop yet, so no route to it"
        : "No route: the stop before has no pin"}
    </div>
  );
}

export function LegRow({
  text,
  mode,
  loading,
  to,
  link,
  onOpen,
}: {
  text: HopText;
  mode: TravelMode | null;
  loading: boolean;
  /** The next stop's name. */
  to: string;
  link: MapLink;
  onOpen: () => void;
}) {
  const Icon = loading ? Loader2 : mode ? MODE_ICONS[mode] : Waypoints;
  return (
    <div className="ml-[13px] flex items-center gap-1 border-l-2 border-dashed border-border py-1 pl-2">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${text.main}. ${text.warning ?? text.sub ?? ""} Ways to get to ${to}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left hover:bg-muted"
      >
        <Icon
          className={cn(
            "size-4 shrink-0 text-muted-foreground",
            loading && "motion-safe:animate-spin",
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] leading-snug font-semibold text-foreground/85">
            {text.main}
          </span>
          {text.warning ? (
            <span className="flex items-start gap-1 text-xs font-medium text-destructive">
              <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden />
              {text.warning}
            </span>
          ) : (
            text.sub && (
              <span className="line-clamp-2 text-xs text-muted-foreground">{text.sub}</span>
            )
          )}
        </span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      </button>
      <ExternalLink href={link.url} variant="icon" label={`Directions to ${to} in ${link.app}`}>
        <Navigation className="size-4" aria-hidden />
      </ExternalLink>
    </div>
  );
}
