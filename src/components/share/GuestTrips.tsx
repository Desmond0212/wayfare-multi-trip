/**
 * The trips this device opened with a view-only link, so there is a way back to them from
 * Wayfare's own address. The link itself may be far up in a chat by now.
 */
import { Link } from "@tanstack/react-router";
import { ChevronRight, Eye } from "lucide-react";
import { useEffect, useState } from "react";
import { guestTrips } from "@/lib/trip-store";
import { cn } from "@/lib/utils";

export function GuestTrips({ className }: { className?: string }) {
  const [trips, setTrips] = useState<ReturnType<typeof guestTrips>>([]);
  useEffect(() => setTrips(guestTrips()), []);
  if (trips.length === 0) return null;
  return (
    <section
      aria-labelledby="guest-trips"
      className={cn("rounded-2xl border border-border bg-card px-4 py-3 text-left", className)}
    >
      <h2 id="guest-trips" className="text-sm text-muted-foreground">
        Opened with a view-only link
      </h2>
      <ul className="divide-y divide-border">
        {trips.map(({ tripId, title }) => (
          <li key={tripId}>
            <Link
              to="/trips/$tripId"
              params={{ tripId }}
              className="flex min-h-11 items-center gap-2 py-2 font-semibold"
            >
              <Eye className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1 break-words">{title}</span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
