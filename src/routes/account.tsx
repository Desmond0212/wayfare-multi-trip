import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, FileUp, LogOut, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import { ConfirmButton, inputClass } from "@/components/more/ui";
import { toast } from "sonner";
import { RequireSignIn } from "@/components/RequireSignIn";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { UserAvatar } from "@/components/UserAvatar";
import { saveHomeCurrency, useDeleteAccount, useSignOut, type Me } from "@/lib/api-client";
import { currencyName, currencyOptions } from "@/lib/countries";

export const Route = createFileRoute("/account")({
  head: () => ({ meta: [{ title: "Account · Wayfare" }] }),
  component: () => <RequireSignIn>{(me) => <Account me={me} />}</RequireSignIn>,
});

function Account({ me }: { me: Me }) {
  const signOut = useSignOut();
  const deleteAccount = useDeleteAccount();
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

      <HomeCurrency current={me.prefs.homeCurrency} />
      <ThemeSwitch className="mt-4" />

      <Link
        to="/import"
        className="mt-4 flex min-h-14 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
          <FileUp className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Import from the Saigon app</span>
          <span className="block text-xs text-muted-foreground">
            Turn a Saigon travel companion backup into a Wayfare trip
          </span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </Link>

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

      <div className="mt-8 flex flex-wrap items-center justify-between gap-2 pb-6">
        <Link
          to="/privacy"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline"
        >
          <ShieldCheck className="size-4" aria-hidden /> Privacy
        </Link>
        <ConfirmButton
          title="Delete your account?"
          description="Your name, email, picture, settings and private checklists are removed, and so are trips nobody else is in. Trips you share pass to another member. This can't be undone."
          confirmLabel="Delete account"
          onConfirm={async () => {
            try {
              await deleteAccount();
              toast.success("Your account was deleted");
              await navigate({ to: "/signin", search: {} });
            } catch {
              toast.error("Couldn't delete your account. Check your connection and try again.");
            }
          }}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-destructive"
        >
          <Trash2 className="size-4" aria-hidden /> Delete account
        </ConfirmButton>
      </div>
    </div>
  );
}

function HomeCurrency({ current }: { current: string }) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  return (
    <section className="mt-4 rounded-2xl border border-border bg-card p-4">
      <label htmlFor="home-currency" className="block text-sm font-semibold">
        Home currency
      </label>
      <p className="mt-1 text-sm text-muted-foreground">
        Prices on your trips are converted into this currency.
      </p>
      <select
        id="home-currency"
        value={current}
        disabled={saving}
        onChange={async (e) => {
          setSaving(true);
          try {
            await saveHomeCurrency(e.target.value);
            await queryClient.invalidateQueries({ queryKey: ["me"] });
            toast.success("Home currency saved");
          } catch {
            toast.error("Couldn't save. Check your connection and try again.");
          } finally {
            setSaving(false);
          }
        }}
        className={`${inputClass} mt-3`}
      >
        {currencyOptions().map((code) => (
          <option key={code} value={code}>
            {code} · {currencyName(code)}
          </option>
        ))}
      </select>
    </section>
  );
}
