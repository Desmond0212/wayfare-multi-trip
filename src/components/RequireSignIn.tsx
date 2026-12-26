import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { GuestTrips } from "@/components/share/GuestTrips";
import { Skeleton } from "@/components/ui/skeleton";
import { HttpError, useMe, type Me } from "@/lib/api-client";

/**
 * Renders children for a signed-in user; sends anyone else to sign in and back here after.
 * `guest` can show something without an account instead, also when the server can't say who this
 * is; it returns null when it has nothing to show.
 */
export function RequireSignIn({
  children,
  guest,
}: {
  children: (me: Me) => ReactNode;
  guest?: () => ReactNode;
}) {
  // Captured once: while the sign-in page loads, the location already reads /signin, and
  // following it would send the traveller to /signin?returnTo=/signin… over and over.
  const href = useRouterState({ select: (s) => s.location.href });
  const [returnTo] = useState(href);
  const navigate = useNavigate();
  const me = useMe();
  const signedOut = me.isSuccess && me.data === null;
  // One failed try is enough: a guest's copy on the device needn't wait for the next ones. It
  // then stays on screen while the server is asked again, until there is an answer.
  const [unsure, setUnsure] = useState(false);
  if (!unsure && !me.isSuccess && me.failureCount > 0) setUnsure(true);
  const guestView = signedOut || (unsure && !me.isSuccess) ? (guest?.() ?? null) : null;
  const leave = signedOut && guestView === null;

  useEffect(() => {
    if (leave) void navigate({ to: "/signin", search: { returnTo }, replace: true });
  }, [leave, navigate, returnTo]);

  if (guestView !== null) return <>{guestView}</>;
  if (me.isPending) {
    return (
      <div className="space-y-4 px-5 pt-10" aria-busy="true" aria-label="Loading">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }
  if (me.isError) {
    const { title, detail } = loadErrorText(me.error);
    return (
      <div className="px-5 pt-16 text-center">
        <h1 className="text-lg font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
        <button
          className="mt-5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          onClick={() => void me.refetch()}
        >
          Try again
        </button>
        <GuestTrips className="mx-auto mt-8 max-w-sm" />
      </div>
    );
  }
  if (!me.data) return null;
  return <>{children(me.data)}</>;
}

/** Says what actually went wrong: the site's setup, the free daily limit, or the connection. */
export function loadErrorText(error: unknown): { title: string; detail: string } {
  if (error instanceof HttpError) {
    if (error.code === "database-not-set-up") {
      return {
        title: "Wayfare isn't set up yet",
        detail: "This site has no database connected. The site owner needs to finish setup.",
      };
    }
    if (error.code === "daily-limit") {
      return {
        title: "Wayfare is resting until tomorrow",
        detail: "The site reached its free daily limit. It comes back at 00:00 UTC.",
      };
    }
    return {
      title: "Wayfare hit a problem",
      detail: "Something went wrong on the server. Try again in a moment.",
    };
  }
  return { title: "Can't reach Wayfare", detail: "Check your connection, then try again." };
}
