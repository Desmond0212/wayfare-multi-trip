/**
 * The trips this device opened with a view-only link, so there is a way back to them from
 * Wayfare's own address. The link itself may be far up in a chat by now.
 */
import { Link } from "@tanstack/react-router";
import { ChevronRight, Eye } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { onGuestLinks } from "@/lib/guest-links";
import { checkGuestTrips, guestTrips } from "@/lib/trip-store";
import { cn } from "@/lib/utils";

export function GuestTrips({
  className,
  otherwise = null,
}: {
  className?: string;
  /** Shown when there are none. */
  otherwise?: ReactNode;
}) {
  // Not known until the device's storage can be read, which is after the page has loaded.
  const [trips, setTrips] = useState<ReturnType<typeof guestTrips> | null>(null);
  useEffect(() => {
    const read = () => setTrips(guestTrips());
    read();
    const stop = onGuestLinks(read);
    // A link may have been turned off since: then its trip isn't offered again.
    let shown = true;
    void checkGuestTrips().then(() => shown && read());
    return () => {
      shown = false;
      stop();
    };
  }, []);
  if (trips === null) return null;
  if (trips.length === 0) return otherwise;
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
