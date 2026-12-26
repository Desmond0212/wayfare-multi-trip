import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { RequireSignIn } from "@/components/RequireSignIn";
import { SyncStatus } from "@/components/trip/SyncStatus";
import { TripProvider, makeActions } from "@/components/trip/TripContext";
import { TripNav } from "@/components/trip/TripNav";
import { Skeleton } from "@/components/ui/skeleton";
import type { Me } from "@/lib/api-client";
import { getTripStore, setCurrentUser, useTripSnapshot } from "@/lib/trip-store";

export const Route = createFileRoute("/trips/$tripId")({
  component: TripLayoutRoute,
});

function TripLayoutRoute() {
  const { tripId } = Route.useParams();
  return <RequireSignIn>{(me) => <TripLayout tripId={tripId} me={me} />}</RequireSignIn>;
}

function TripLayout({ tripId, me }: { tripId: string; me: Me }) {
  useEffect(() => setCurrentUser(me.user.id), [me.user.id]);
  useEffect(() => getTripStore(tripId).start(), [tripId]);
  const trip = useTripSnapshot(tripId);
  const actions = useMemo(() => makeActions(tripId), [tripId]);

  if (trip.status === "gone") {
    return (
      <div className="px-6 pt-20 text-center">
        <h1 className="font-display text-2xl font-semibold">This trip isn&apos;t available</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          It may have been deleted, or the owner removed you. Ask them for a new invite link if you
          should still have access.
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
      <TripNav tripId={tripId} />
    </TripProvider>
  );
}
