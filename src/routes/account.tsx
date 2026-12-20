import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { RequireSignIn } from "@/components/RequireSignIn";
import { UserAvatar } from "@/components/UserAvatar";
import { useSignOut, type Me } from "@/lib/api-client";

export const Route = createFileRoute("/account")({
  head: () => ({ meta: [{ title: "Account · Wayfare" }] }),
  component: () => <RequireSignIn>{(me) => <Account me={me} />}</RequireSignIn>,
});

function Account({ me }: { me: Me }) {
  const signOut = useSignOut();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);

  return (
    <div className="px-5 pt-[calc(1.25rem+env(safe-area-inset-top))]">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Account</h1>

      <section className="mt-6 flex items-center gap-4 rounded-2xl border border-border bg-card p-4 shadow-card">
        <UserAvatar name={me.user.name} url={me.user.avatarUrl} className="size-14 text-base" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{me.user.name}</p>
          {me.user.email && (
            <p className="truncate text-sm text-muted-foreground">{me.user.email}</p>
          )}
          <p className="mt-0.5 text-xs text-muted-foreground">
            {me.user.provider === "dev"
              ? "Test account (local dev server)"
              : "Signed in with Google"}
          </p>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-border bg-card p-4">
        <p className="text-sm font-semibold">Home currency</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {me.prefs.homeCurrency} · Choosing your currency arrives with trips in the next update.
        </p>
      </section>

      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await signOut();
            await navigate({ to: "/signin", search: {} });
          } catch {
            toast.error("Couldn't sign out. Check your connection and try again.");
            setBusy(false);
          }
        }}
        className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-border bg-card font-semibold text-destructive disabled:opacity-60"
      >
        <LogOut className="size-4" aria-hidden /> Sign out
      </button>
    </div>
  );
}
