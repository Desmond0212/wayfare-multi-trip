import { createFileRoute } from "@tanstack/react-router";
import { RequireSignIn } from "@/components/RequireSignIn";
import { JoinInvite } from "@/components/share/JoinInvite";

export const Route = createFileRoute("/join/$token")({
  head: () => ({ meta: [{ title: "Join a trip · Wayfare" }] }),
  component: JoinScreen,
});

function JoinScreen() {
  const { token } = Route.useParams();
  return (
    <RequireSignIn>
      {() => (
        <div className="mx-auto max-w-lg px-5 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-[calc(1.25rem+env(safe-area-inset-top))]">
          <h1 className="mb-4 font-display text-3xl font-semibold tracking-tight">Join a trip</h1>
          <JoinInvite token={token} />
        </div>
      )}
    </RequireSignIn>
  );
}
