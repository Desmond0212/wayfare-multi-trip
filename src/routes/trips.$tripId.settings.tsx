import { createFileRoute } from "@tanstack/react-router";
import { SettingsScreen } from "@/components/more/SettingsScreen";

export const Route = createFileRoute("/trips/$tripId/settings")({
  head: () => ({ meta: [{ title: "Trip settings · Wayfare" }] }),
  component: SettingsScreen,
});
