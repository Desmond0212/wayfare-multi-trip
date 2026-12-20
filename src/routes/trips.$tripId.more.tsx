import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/trips/$tripId/more")({
  component: () => <ComingSoon title="More" />,
});
