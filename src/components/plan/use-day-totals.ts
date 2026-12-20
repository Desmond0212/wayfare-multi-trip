import { useEffect, useState } from "react";
import type { ChainLeg } from "@/lib/day-route";
import { getLeg } from "@/lib/routing";

export interface DayTotals {
  walkKm: number;
  rides: number;
  /** Legs measured as straight lines because the route service couldn't be reached. */
  estimated: number;
  ready: boolean;
}

/** Walking distance and ride count for a day; reuses the same cached legs as the rows. */
export function useDayTotals(legs: ChainLeg[], walkLimitKm: number): DayTotals {
  const routed = legs.filter((l): l is Extract<ChainLeg, { from: unknown }> => "from" in l);
  const key = routed
    .map((l) => `${l.from.coords.lat},${l.from.coords.lng}>${l.to.coords.lat},${l.to.coords.lng}`)
    .join("|");
  const [totals, setTotals] = useState<{ key: string; value: DayTotals } | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all(routed.map((l) => getLeg(l.from.coords, l.to.coords, walkLimitKm))).then(
      (results) => {
        if (!active) return;
        const value: DayTotals = { walkKm: 0, rides: 0, estimated: 0, ready: true };
        for (const leg of results) {
          if (leg.source === "straight-line") value.estimated += 1;
          if (leg.verdict === "walk") value.walkKm += leg.routeKm ?? 0;
          else if (leg.verdict === "likely-walk") value.walkKm += leg.straightKm;
          else value.rides += 1;
        }
        setTotals({ key: `${key}@${walkLimitKm}`, value });
      },
    );
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, walkLimitKm]);

  if (!totals || totals.key !== `${key}@${walkLimitKm}`) {
    return { walkKm: 0, rides: 0, estimated: 0, ready: routed.length === 0 };
  }
  return totals.value;
}
