import { createFileRoute } from "@tanstack/react-router";
import { MoreScreen } from "@/components/more/MoreScreen";

export const Route = createFileRoute("/trips/$tripId/more")({
  head: () => ({ meta: [{ title: "More · Wayfare" }] }),
  component: MoreScreen,
});
