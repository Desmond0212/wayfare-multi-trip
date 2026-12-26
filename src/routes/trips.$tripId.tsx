import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { RequireSignIn } from "@/components/RequireSignIn";
import { SyncStatus } from "@/components/trip/SyncStatus";
import { TripProvider, makeActions } from "@/components/trip/TripContext";
import { TripNav } from "@/components/trip/TripNav";
import { Skeleton } from "@/components/ui/skeleton";
import type { Me } from "@/lib/api-client";
import { guestLink } from "@/lib/guest-links";
import { guestMe, isStandIn } from "@/lib/guest-me";
import { getTripStore, setCurrentUser, useTripSnapshot } from "@/lib/trip-store";

export const Route = createFileRoute("/trips/$tripId")({
  component: TripLayoutRoute,
});

function TripLayoutRoute() {
  const { tripId } = Route.useParams();
  return (
    <RequireSignIn
      guest={() => {
        const token = guestLink(tripId);
        return token && <GuestTrip key={token} tripId={tripId} token={token} />;
      }}
    >
      {(me) => <TripLayout key="member" tripId={tripId} me={me} />}
    </RequireSignIn>
  );
}

/** The trip as its view-only link shows it, for someone who isn't in the group. */
function GuestTrip({ tripId, token, me }: { tripId: string; token: string; me?: Me }) {
  const [standIn] = useState(guestMe);
  return <TripLayout tripId={tripId} me={me ?? standIn} guestToken={token} />;
}

function TripLayout({
  tripId,
  me,
  guestToken = null,
}: {
  tripId: string;
  me: Me;
  guestToken?: string | null;
}) {
  useEffect(() => setCurrentUser(guestToken ? null : me.user.id), [me.user.id, guestToken]);
  useEffect(() => getTripStore(tripId, guestToken).start(), [tripId, guestToken]);
  const trip = useTripSnapshot(tripId, guestToken);
  const actions = useMemo(() => makeActions(tripId, guestToken), [tripId, guestToken]);

  // Signed in but only looking: their link shows the trip, and lets them join from there.
  const link = !guestToken && !trip.loaded ? guestLink(tripId) : null;
  const looked = useRef(false);
  useEffect(() => {
    // The link went without this screen: they joined in another tab, so the trip is theirs now.
    if (!link && looked.current) void getTripStore(tripId).poll(true);
    looked.current = link !== null;
  }, [link, tripId]);

  if (trip.status === "gone" && guestToken) {
    return (
      <div className="px-6 pt-[calc(5rem+var(--safe-top))] text-center">
        <h1 className="font-display text-2xl font-semibold">This link doesn&apos;t work anymore</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          The group&apos;s admin turned it off, made a new one or deleted the trip. Ask them for a
          fresh link.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          {isStandIn(me) ? "Go to Wayfare" : "Back to your trips"}
        </Link>
      </div>
    );
  }

  if (link) return <GuestTrip key={link} tripId={tripId} token={link} me={me} />;

  if (trip.status === "gone") {
    return (
      <div className="px-6 pt-20 text-center">
        <h1 className="font-display text-2xl font-semibold">This trip isn&apos;t available</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          It may have been deleted, or the group&apos;s admin removed you. Ask them for a new invite
          link if you should still have access.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          Back to your trips
        </Link>
      </div>
    );
  }

  if (!trip.loaded) {
    return (
      <div className="space-y-4 px-5 pt-10" aria-busy="true" aria-label="Loading trip">
        {trip.status === "offline" ? (
          <p className="text-sm text-muted-foreground">
            You&apos;re offline and this trip hasn&apos;t been opened on this device yet. It will
            load when you&apos;re back online.
          </p>
        ) : (
          <>
            <Skeleton className="h-48 w-full rounded-3xl" />
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </>
        )}
      </div>
    );
  }

  return (
    <TripProvider value={{ tripId, trip, actions, me }}>
      <div className="lg:pl-24 lg:[--tabs-left:6rem]">
        <SyncStatus />
        <Outlet />
      </div>
      <TripNav tripId={tripId} signedIn={!isStandIn(me)} />
    </TripProvider>
  );
}
