/** What someone who opened a view-only link without an account sees in place of the group's parts. */
import { Link } from "@tanstack/react-router";
import { Eye, LogIn } from "lucide-react";
import type { ReactNode } from "react";
import { primaryButton, secondaryButton } from "@/components/more/ui";
import { useTrip } from "@/components/trip/TripContext";
import { guestLink } from "@/lib/guest-links";
import { cn } from "@/lib/utils";

/** Signs in and comes back to the invite, where they can join the trip. */
export function SignInToJoin({ className }: { className?: string }) {
  const { tripId } = useTrip();
  const token = guestLink(tripId);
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
  const { trip } = useTrip();
  const owner = trip.members[0]?.name;
  return (
    <section className="rounded-2xl bg-clay-soft p-4 text-sm text-clay" aria-label="View only">
      <p className="flex items-center gap-2 font-semibold">
        <Eye className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 break-words">View only{owner ? ` · shared by ${owner}` : ""}</span>
      </p>
      <p className="mt-1">
        You can look around without an account. Sign in if you want to join the group, comment, or
        copy the trip.
      </p>
      <SignInToJoin className="mt-3" />
    </section>
  );
}

/** Shows a screen only to people on the trip. A guest who finds its address is told why not. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const { trip, tripId } = useTrip();
  if (!trip.guest) return children;
  return (
    <div className="mx-auto max-w-md px-5 pt-[calc(3rem+var(--safe-top))] text-center">
      <h1 className="font-display text-2xl font-semibold">This part is for the group</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The view-only link shows the plan, places and map. Sign in and join the trip to see the
        rest.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <SignInToJoin />
        <Link to="/trips/$tripId" params={{ tripId }} className={secondaryButton}>
          Back to the trip
        </Link>
      </div>
    </div>
  );
}
