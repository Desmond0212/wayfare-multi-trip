import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/trips/$tripId/share")({
  component: () => <ComingSoon title="Share" />,
});
