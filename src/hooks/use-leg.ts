import { useEffect, useRef, useState } from "react";
import type { Coordinates } from "@/lib/model";
import { getLeg, type Leg } from "@/lib/routing";

/** Fetches (or reads from cache) the route leg between two points. */
export function useLeg(
  from: Coordinates | null,
  to: Coordinates | null,
  walkLimitKm: number,
): { status: "idle" | "loading" | "done"; leg: Leg | null } {
  const [result, setResult] = useState<{ key: string; leg: Leg } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const resultRef = useRef(result);
  resultRef.current = result;

  // A straight-line fallback means the route could not be fetched: try again once back online.
  useEffect(() => {
    const retry = () => {
      if (resultRef.current?.leg.source === "straight-line") setAttempt((n) => n + 1);
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);
  const key = from && to ? `${from.lat},${from.lng}>${to.lat},${to.lng}@${walkLimitKm}` : "";

  useEffect(() => {
    if (!from || !to) return;
    let active = true;
    void getLeg(from, to, walkLimitKm).then((leg) => {
      if (active) setResult({ key, leg });
    });
    return () => {
      active = false;
    };
    // `key` captures every input; `attempt` re-asks after reconnecting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  if (!key) return { status: "idle", leg: null };
  if (result?.key !== key) return { status: "loading", leg: null };
  return { status: "done", leg: result.leg };
}
