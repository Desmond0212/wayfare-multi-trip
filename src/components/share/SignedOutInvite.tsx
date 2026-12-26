/**
 * The screen an invite link opens for someone who isn't signed in. A view-only link goes straight
 * to the trip. An edit link says who sent it and asks them to sign in: nothing about the trip
 * itself, which the server doesn't tell either.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogIn, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { primaryButton } from "@/components/more/ui";
import { InviteProblem, invitePending, retryInvite } from "@/components/share/JoinInvite";
import { lookAtInvite } from "@/lib/api-client";
import { guestTripOf, rememberGuestLink } from "@/lib/guest-links";

export function SignedOutInvite({ token }: { token: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Opened here before: go on without asking, so the message's link also works offline.
  const [known] = useState(() => guestTripOf(token));
  const look = useQuery({
    queryKey: ["invite-signed-out", token],
    queryFn: () => lookAtInvite(token),
    enabled: !known,
    retry: retryInvite,
  });
  const tripId = known ?? (look.data?.role === "viewer" ? look.data.tripId : null);

  useEffect(() => {
    if (!tripId) return;
    rememberGuestLink(tripId, token);
    void navigate({ to: "/trips/$tripId", params: { tripId }, replace: true });
  }, [tripId, token, navigate]);

  if (tripId || look.isPending) return invitePending;
  if (look.isError)
    return (
      <InviteProblem
        error={look.error}
        home="Go to Wayfare"
        onRetry={() => {
          void queryClient.invalidateQueries({ queryKey: ["me"] });
          void look.refetch();
        }}
      />
    );

  const inviter = look.data.role === "editor" ? look.data.inviterName : "Someone";
  return (
    <article className="rounded-2xl border border-border bg-card p-6 text-center shadow-card">
      <Users className="mx-auto size-8 text-primary" aria-hidden />
      <h2 className="mt-3 break-words font-display text-xl font-semibold">
        {inviter} invited you to plan a trip together
      </h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
        This link lets you change the trip, so sign in first. Then you can see it and join the
        group.
      </p>
      <Link
        to="/signin"
        search={{ returnTo: `/join/${token}` }}
        className={`${primaryButton} mt-5 w-full`}
      >
        <LogIn className="size-4" aria-hidden /> Sign in or register
      </Link>
      <p className="mx-auto mt-3 max-w-sm text-xs text-muted-foreground">
        New to Wayfare? Continue with your Google account and yours is made for you. It&apos;s free.
      </p>
    </article>
  );
}
