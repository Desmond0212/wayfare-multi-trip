import { createFileRoute } from "@tanstack/react-router";
import { GuestMore } from "@/components/more/GuestMore";
import { MoreScreen } from "@/components/more/MoreScreen";
import { useTrip } from "@/components/trip/TripContext";

export const Route = createFileRoute("/trips/$tripId/more")({
  head: () => ({ meta: [{ title: "More · Wayfare" }] }),
  component: More,
});

function More() {
  return useTrip().trip.guest ? <GuestMore /> : <MoreScreen />;
}
