import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Compass, FlaskConical } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ConfirmButton } from "@/components/more/ui";
import { GuestTrips } from "@/components/share/GuestTrips";
import { apiFetch, useAuthOptions, useMe } from "@/lib/api-client";
import { clearTripCopies, hasDeviceCopies } from "@/lib/trip-store";

const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled.",
  "state-mismatch": "That sign-in link expired. Please try again.",
  "token-exchange-failed": "Google didn't confirm the sign-in. Please try again.",
  "profile-failed": "Couldn't read your Google profile. Please try again.",
  "google-not-set-up": "Google sign-in isn't set up on this site yet.",
};

interface SignInSearch {
  returnTo?: string;
  error?: string;
}

export const Route = createFileRoute("/signin")({
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    ...(typeof search["returnTo"] === "string" ? { returnTo: search["returnTo"] } : {}),
    ...(typeof search["error"] === "string" ? { error: search["error"] } : {}),
  }),
  head: () => ({ meta: [{ title: "Sign in · Wayfare" }] }),
  component: SignIn,
});

function safeReturnTo(value: string | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

function SignIn() {
  const { returnTo, error } = Route.useSearch();
  const target = safeReturnTo(returnTo);
  const me = useMe();
  const options = useAuthOptions();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  if (me.data) return <Navigate to={target} replace />;

  const googleHref = `/api/auth/google?returnTo=${encodeURIComponent(target)}`;
  const googleReady = options.data?.google === true;

  async function devSignIn(who: "alex" | "mei") {
    setBusy(true);
    try {
      await apiFetch(`/api/auth/dev?as=${who}`, { method: "POST" });
      await queryClient.invalidateQueries();
      window.location.assign(target);
    } catch {
      toast.error("Test sign-in failed. Is the local database running?");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-(--page-height) flex-col">
      <section className="relative isolate overflow-hidden rounded-b-[2rem] bg-brand px-6 pb-10 pt-[calc(2.5rem+var(--safe-top))] text-brand-foreground">
        <div
          aria-hidden
          className="absolute -bottom-16 -right-16 -z-10 size-64 rounded-full bg-[radial-gradient(circle,var(--brand-glow)_0%,transparent_70%)] opacity-70"
        />
        <Compass className="size-9" aria-hidden />
        <h1 className="mt-16 font-display text-4xl font-semibold tracking-tight">Wayfare</h1>
        <p className="mt-2 max-w-xs text-base opacity-85">
          Plan trips anywhere.
          <br />
          Travel them together.
        </p>
      </section>

      <div className="flex flex-1 flex-col gap-3 px-6 pt-8 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-clay-soft px-4 py-3 text-sm font-medium text-clay"
          >
            {ERRORS[error] ?? "Sign-in didn't work. Please try again."}
          </p>
        )}

        {googleReady ? (
          <a
            href={googleHref}
            className="flex h-12 items-center justify-center gap-3 rounded-2xl border border-border bg-card font-semibold shadow-card"
          >
            <GoogleMark />
            Continue with Google
          </a>
        ) : (
          <div className="rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
            {options.isPending
              ? "Loading sign-in options…"
              : "Google sign-in isn't set up on this site yet."}
          </div>
        )}

        {options.data?.dev && (
          <div className="mt-2 rounded-2xl border border-dashed border-clay/50 bg-clay-soft/50 p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-clay">
              <FlaskConical className="size-4" aria-hidden /> Local dev server only
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                disabled={busy}
                onClick={() => void devSignIn("alex")}
                className="h-11 rounded-xl bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                Sign in as Alex
              </button>
              <button
                disabled={busy}
                onClick={() => void devSignIn("mei")}
                className="h-11 rounded-xl border border-border bg-card text-sm font-semibold disabled:opacity-60"
              >
                Sign in as Mei
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Two test accounts for trying out sharing. This box never appears on the live site.
            </p>
          </div>
        )}

        <GuestTrips className="mt-2" />
        <DeviceCopies />

        <p className="mt-auto pt-6 text-center text-xs text-muted-foreground">
          No password to remember. Your trips are private until you share them.{" "}
          <Link to="/privacy" className="underline">
            Privacy
          </Link>
        </p>
      </div>
    </div>
  );
}

/**
 * A session that ran out, or an account deleted elsewhere, leaves this device's copies in place
 * so unsent changes survive signing in again. Whoever holds the phone can clear them here.
 */
function DeviceCopies() {
  const [present, setPresent] = useState(false);
  useEffect(() => setPresent(hasDeviceCopies()), []);
  if (!present) return null;
  return (
    <div className="mt-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm">
      <p className="text-muted-foreground">
        This device still has trips and travel details from the last sign-in. They open again when
        the same person signs in.
      </p>
      <ConfirmButton
        className="mt-1 min-h-11 font-semibold text-destructive underline underline-offset-4"
        title="Remove everything saved on this device?"
        description="Trips stay safe in the account. Passport details typed here, and changes that weren't sent yet, are gone for good. Trips opened with a view-only link need their link again."
        confirmLabel="Remove"
        onConfirm={() => {
          clearTripCopies();
          setPresent(false);
        }}
      >
        Remove them from this device
      </ConfirmButton>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}
