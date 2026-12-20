import { createFileRoute } from "@tanstack/react-router";
import { ComingSoon } from "@/components/ComingSoon";

export const Route = createFileRoute("/join/$token")({
  component: () => <ComingSoon title="Join a trip" />,
});
