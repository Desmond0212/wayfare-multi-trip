import { CarTaxiFront, Footprints, Loader2, Navigation, Unlink } from "lucide-react";
import { ExternalLink } from "@/components/ExternalLink";
import { useLeg } from "@/hooks/use-leg";
import type { ChainLeg } from "@/lib/day-route";
import { googleDirectionsUrl } from "@/lib/places";
import { legText } from "@/components/plan/plan-utils";

export function LegRow({
  leg,
  walkLimitKm,
  useGrab,
}: {
  leg: ChainLeg;
  walkLimitKm: number;
  useGrab: boolean;
}) {
  const from = "from" in leg ? leg.from.coords : null;
  const to = "to" in leg ? leg.to.coords : null;
  const { status, leg: result } = useLeg(from, to, walkLimitKm);

  if ("broken" in leg) {
    return (
      <div className="ml-[13px] flex items-center gap-2 border-l-2 border-dashed border-border py-2 pl-4 text-xs text-muted-foreground">
        <Unlink className="size-3.5 shrink-0" aria-hidden />
        {leg.broken === "unlocated-to"
          ? "No pin for this stop yet, so no route to it"
          : "No route: the stop before has no pin"}
      </div>
    );
  }

  const walking = result?.verdict === "walk" || result?.verdict === "likely-walk";
  const text = result ? legText(result, useGrab ? "Grab" : "taxi") : null;
  const Icon = walking ? Footprints : CarTaxiFront;

  return (
    <div className="ml-[13px] flex flex-wrap items-center gap-x-2 gap-y-1 border-l-2 border-dashed border-border py-2 pl-4 text-xs text-muted-foreground">
      {status !== "done" || !text ? (
        <span className="flex items-center gap-1.5">
          <Loader2 className="size-3.5 animate-spin" aria-hidden /> Working out the route…
        </span>
      ) : (
        <>
          <span className="flex items-center gap-1.5 text-foreground/80">
            <Icon className="size-3.5 shrink-0" aria-hidden />
            {text.main}
          </span>
          {text.hint && <span className="font-semibold text-clay">{text.hint}</span>}
          <ExternalLink
            href={googleDirectionsUrl(leg.to.coords, walking ? "walking" : "driving")}
            variant="plain"
            className="min-h-9 text-xs"
          >
            <Navigation className="size-3" aria-hidden /> Directions
          </ExternalLink>
        </>
      )}
    </div>
  );
}
