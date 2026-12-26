/** What someone looking with a view-only link sees in place of the group's parts. */
import { Link } from "@tanstack/react-router";
import { Eye, LogIn, UserPlus } from "lucide-react";
import type { ReactNode } from "react";
import { primaryButton, secondaryButton } from "@/components/more/ui";
import { useTrip } from "@/components/trip/TripContext";
import { guestLink } from "@/lib/guest-links";
import { isStandIn } from "@/lib/guest-me";
import { cn } from "@/lib/utils";

/** To the invite, where they can join the group; by way of signing in when they need to. */
export function JoinGroup({ className }: { className?: string }) {
  const { tripId, me } = useTrip();
  const token = guestLink(tripId);
  if (token && !isStandIn(me)) {
    return (
      <Link to="/join/$token" params={{ token }} className={cn(primaryButton, className)}>
        <UserPlus className="size-4" aria-hidden /> Join the group
      </Link>
    );
  }
  return (
    <Link
      to="/signin"
      search={{ returnTo: token ? `/join/${token}` : `/trips/${tripId}` }}
      className={cn(primaryButton, className)}
    >
      <LogIn className="size-4" aria-hidden /> Sign in to join
    </Link>
  );
}

/** At the top of the trip's home: whose trip this is and what an account adds. */
export function GuestBanner() {
  const { trip, me } = useTrip();
  const sender = trip.members[0]?.name;
  return (
    <section className="rounded-2xl bg-clay-soft p-4 text-sm text-clay" aria-label="View only">
      <p className="flex items-center gap-2 font-semibold">
        <Eye className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">
          View only{sender ? ` · shared by ${sender}` : ""}
        </span>
      </p>
      <p className="mt-1">
        {isStandIn(me)
          ? "You can look around without an account. Sign in if you want to join the group, comment, or copy the trip."
          : "You're looking without being in the group. Join it to comment or copy the trip."}
      </p>
      <JoinGroup className="mt-3" />
    </section>
  );
}

/** Shows a screen only to people on the trip. A guest who finds its address is told why not. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const { trip, tripId, me } = useTrip();
  if (!trip.guest) return children;
  return (
    <div className="mx-auto max-w-md px-5 pt-[calc(3rem+var(--safe-top))] text-center">
      <h1 className="font-display text-2xl font-semibold">This part is for the group</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The view-only link shows the plan, places and map.{" "}
        {isStandIn(me) ? "Sign in and join" : "Join"} the group to see the rest.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <JoinGroup />
        <Link to="/trips/$tripId" params={{ tripId }} className={secondaryButton}>
          Back to the trip
        </Link>
      </div>
    </div>
  );
}
