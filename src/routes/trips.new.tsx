import { createFileRoute } from "@tanstack/react-router";
import { RequireSignIn } from "@/components/RequireSignIn";
import { NewTripWizard } from "@/components/wizard/NewTripWizard";

export const Route = createFileRoute("/trips/new")({
  head: () => ({ meta: [{ title: "New trip · Wayfare" }] }),
  component: () => <RequireSignIn>{(me) => <NewTripWizard me={me} />}</RequireSignIn>,
});
