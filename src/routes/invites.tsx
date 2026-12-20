import { createFileRoute } from "@tanstack/react-router";
import { Link2 } from "lucide-react";
import { RequireSignIn } from "@/components/RequireSignIn";

export const Route = createFileRoute("/invites")({
  head: () => ({ meta: [{ title: "Invites · Wayfare" }] }),
  component: () => <RequireSignIn>{() => <Invites />}</RequireSignIn>,
});

function Invites() {
  return (
    <div className="px-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Invites</h1>
      <div className="mt-6 rounded-2xl border border-dashed border-border px-6 py-10 text-center">
        <Link2 className="mx-auto size-8 text-muted-foreground" aria-hidden />
        <p className="mt-3 font-display text-xl font-semibold">No invites waiting</p>
        <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">
          Friends invite you by sending a trip link. Open the link on this phone and you can join
          the trip from there.
        </p>
      </div>
    </div>
  );
}
