/** The "More" tab for someone looking with a view-only link: only what works outside the group. */
import { useNavigate } from "@tanstack/react-router";
import { ConfirmButton, dangerButton, Section } from "@/components/more/ui";
import { About, WalkLimit } from "@/components/more/MoreScreen";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { JoinGroup } from "@/components/trip/GuestParts";
import { useTrip } from "@/components/trip/TripContext";
import { forgetGuestLink } from "@/lib/guest-links";
import { isStandIn } from "@/lib/guest-me";
import { clearGuestCopy } from "@/lib/trip-store";
import { cn } from "@/lib/utils";

export function GuestMore() {
  const { tripId, trip, actions, me } = useTrip();
  const navigate = useNavigate();
  return (
    <div className="mx-auto max-w-5xl px-5 pt-[calc(1.25rem+var(--safe-top))]">
      <h1 className="font-display text-3xl font-semibold tracking-tight">More</h1>
      <p className="mt-1 truncate text-sm text-muted-foreground">{trip.trip?.title}</p>
      <div className="fold-split mt-5 grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Section
            title="Join the group"
            description="You can then comment, keep your own checklist and copy the trip."
          >
            <JoinGroup />
          </Section>
          <WalkLimit value={trip.prefs.walkLimitKm} onChange={(km) => actions.setWalkLimit(km)} />
          <ThemeSwitch />
        </div>
        <div className="min-w-0 space-y-4">
          <About storage={false} />
          <Section
            title="On this device"
            description="A copy of the trip is kept here, so it opens without a connection."
          >
            <ConfirmButton
              className={cn(dangerButton, "w-full")}
              title="Remove this trip from the device?"
              description="Nothing changes for the group. Open the link again to come back."
              confirmLabel="Remove"
              onConfirm={async () => {
                if (isStandIn(me)) await navigate({ to: "/signin", search: {} });
                else await navigate({ to: "/" });
                forgetGuestLink(tripId);
                clearGuestCopy(tripId);
              }}
            >
              Remove from this device
            </ConfirmButton>
          </Section>
        </div>
      </div>
    </div>
  );
}
