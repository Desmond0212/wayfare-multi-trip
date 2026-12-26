import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/more/ui";
import { SharePanel } from "@/components/share/SharePanel";
import { MembersOnly } from "@/components/trip/GuestParts";
import { useTrip } from "@/components/trip/TripContext";

export const Route = createFileRoute("/trips/$tripId/share")({
  head: () => ({ meta: [{ title: "Share · Wayfare" }] }),
  component: () => (
    <MembersOnly>
      <ShareScreen />
    </MembersOnly>
  ),
});

function ShareScreen() {
  const { tripId, trip, me } = useTrip();
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader title="Share" subtitle={trip.trip?.title} back={{ tripId, label: "More" }} />
      <div className="mt-4 px-5">
        <SharePanel
          tripId={tripId}
          title={trip.trip?.title ?? "Trip"}
          members={trip.members}
          myRole={trip.myRole}
          myUserId={me.user.id}
        />
      </div>
    </div>
  );
}
