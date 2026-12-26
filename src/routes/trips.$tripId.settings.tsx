import { createFileRoute } from "@tanstack/react-router";
import { SettingsScreen } from "@/components/more/SettingsScreen";
import { MembersOnly } from "@/components/trip/GuestParts";

export const Route = createFileRoute("/trips/$tripId/settings")({
  head: () => ({ meta: [{ title: "Trip settings · Wayfare" }] }),
  component: () => (
    <MembersOnly>
      <SettingsScreen />
    </MembersOnly>
  ),
});
