/**
 * The screen an invite link opens for someone signed in: what the trip is, who invited you, and
 * the access you'd get, with the question whether to join on top. `SignedOutInvite` is for
 * everyone else.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CalendarDays, Link2Off, MapPin, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { primaryButton, RoleChip, ROLE_EXPLAINED, secondaryButton } from "@/components/more/ui";
import { loadErrorText } from "@/components/RequireSignIn";
import { JoinDialog } from "@/components/share/JoinDialog";
import { UserAvatar } from "@/components/UserAvatar";
import { Skeleton } from "@/components/ui/skeleton";
import { acceptInvite, HttpError, previewInvite, type InvitePreview } from "@/lib/api-client";
import { forgetGuestLink, rememberGuestLink } from "@/lib/guest-links";
import { bringGuestPrefs, clearGuestCopy, getTripStore, guestPrefs } from "@/lib/trip-store";
import { flagEmoji, formatDateRange } from "@/lib/trips";

const RANK = { viewer: 0, editor: 1, owner: 2 } as const;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export const retryInvite = (count: number, error: unknown) =>
  !(error instanceof HttpError && error.status < 500) && count < 2;

export const invitePending = (
  <div className="space-y-4" aria-busy="true" aria-label="Loading invite">
    <Skeleton className="h-40 w-full rounded-2xl" />
    <Skeleton className="h-12 w-full rounded-full" />
  </div>
);

/** The link is dead, or it couldn't be looked up right now. */
export function InviteProblem({
  error,
  home,
  onRetry,
}: {
  error: unknown;
  /** Where the way out leads, in the reader's words. */
  home: string;
  onRetry: () => void;
}) {
  const dead = error instanceof HttpError && error.status < 500;
  const trouble = loadErrorText(error);
  return (
    <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-card">
      <Link2Off className="mx-auto size-8 text-muted-foreground" aria-hidden />
      <h2 className="mt-3 font-display text-xl font-semibold">
        {dead ? "This link doesn't work" : trouble.title}
      </h2>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
        {dead
          ? "It may have been turned off or replaced with a new one. Ask the person who sent it for a fresh link."
          : trouble.detail}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {!dead && (
          <button type="button" className={primaryButton} onClick={onRetry}>
            Try again
          </button>
        )}
        <Link to="/" className={secondaryButton}>
          {home}
        </Link>
      </div>
    </div>
  );
}

/** On the trip, so what this device kept while they were only looking can go. */
function stopBeingGuest(tripId: string) {
  forgetGuestLink(tripId);
  clearGuestCopy(tripId);
  // It may also have been told before that the trip is closed to them.
  void getTripStore(tripId).refresh();
}

export function JoinInvite({ token }: { token: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Asked as soon as the link opens; the button under the invite asks again.
  const [asking, setAsking] = useState(true);
  const preview = useQuery({
    queryKey: ["invite", token],
    queryFn: () => previewInvite(token),
    retry: retryInvite,
  });
  const memberOf = preview.data?.myRole ? preview.data.tripId : null;
  useEffect(() => {
    if (memberOf) stopBeingGuest(memberOf);
  }, [memberOf]);

  if (preview.isPending) return invitePending;
  if (preview.isError)
    return (
      <InviteProblem
        error={preview.error}
        home="Your trips"
        onRetry={() => void preview.refetch()}
      />
    );

  const invite = preview.data;
  const already = invite.myRole !== null;
  const upgrade = already && RANK[invite.role] > RANK[invite.myRole!];

  const toTrip = (tripId: string) =>
    navigate({ to: "/trips/$tripId", params: { tripId }, replace: true });

  async function join() {
    try {
      const prefs = already ? {} : guestPrefs(invite.tripId);
      const { tripId, role } = await acceptInvite(token);
      stopBeingGuest(tripId);
      await bringGuestPrefs(tripId, prefs);
      await queryClient.invalidateQueries({ queryKey: ["trips"] });
      await toTrip(tripId);
      queryClient.setQueryData<InvitePreview>(["invite", token], { ...invite, myRole: role });
      toast.success(upgrade ? "You can edit this trip now" : `You joined “${invite.title}”`);
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) await preview.refetch();
      else toast.error("Couldn't join right now. Check your connection and try again.");
    }
  }

  /** The link shows the trip to anyone, so having an account mustn't mean having to join. */
  function look() {
    rememberGuestLink(invite.tripId, token);
    void toTrip(invite.tripId);
  }

  return (
    <div className="space-y-4">
      <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="bg-brand px-5 py-5 text-brand-foreground">
          <div className="flex items-center gap-3">
            <UserAvatar
              name={invite.inviterName}
              url={invite.inviterAvatarUrl}
              className="size-10"
            />
            <p className="min-w-0 text-sm">
              <span className="font-semibold">{invite.inviterName}</span> invited you to
            </p>
          </div>
          <h2 className="mt-3 font-display text-2xl font-semibold leading-tight">{invite.title}</h2>
          {invite.countries.length > 0 && (
            <p className="mt-1 text-2xl" aria-hidden>
              {invite.countries.map(flagEmoji).join(" ")}
            </p>
          )}
        </div>
        <dl className="grid grid-cols-1 gap-3 p-5 text-sm xs:grid-cols-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
            <dt className="sr-only">Dates</dt>
            <dd>{formatDateRange(invite.startDate, invite.endDate)}</dd>
          </div>
          <div className="flex items-center gap-2">
            <Users className="size-4 text-muted-foreground" aria-hidden />
            <dt className="sr-only">People</dt>
            <dd>
              {invite.memberCount} {invite.memberCount === 1 ? "person" : "people"}
            </dd>
          </div>
          <div className="flex items-center gap-2">
            <MapPin className="size-4 text-muted-foreground" aria-hidden />
            <dt className="sr-only">Places and days</dt>
            <dd>
              {plural(invite.placeCount, "place")} · {plural(invite.dayCount, "day")}
            </dd>
          </div>
        </dl>
        <div className="border-t border-border px-5 py-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {already ? "Your access" : "You'll join as"}
          </p>
          <div className="mt-2 flex items-start gap-2">
            <RoleChip role={upgrade || !already ? invite.role : invite.myRole!} />
            <p className="text-sm text-muted-foreground">
              {ROLE_EXPLAINED[upgrade || !already ? invite.role : invite.myRole!]}
            </p>
          </div>
          {already && (
            <p className="mt-3 text-sm">
              {upgrade
                ? "You're already on this trip. This link gives you edit access."
                : "You're already on this trip."}
            </p>
          )}
        </div>
      </article>

      <div className="flex flex-col gap-2 xs:flex-row">
        {already && !upgrade ? (
          <Link
            to="/trips/$tripId"
            params={{ tripId: invite.tripId }}
            className={`${primaryButton} xs:flex-1`}
          >
            Open trip
          </Link>
        ) : (
          <button
            type="button"
            className={`${primaryButton} xs:flex-1`}
            onClick={() => setAsking(true)}
          >
            {upgrade ? "Get edit access" : "Join this trip"}
          </button>
        )}
        <Link to="/" className={`${secondaryButton} xs:flex-1`}>
          Your trips
        </Link>
      </div>
      <JoinDialog
        invite={invite}
        open={asking && (!already || upgrade)}
        onClose={() => setAsking(false)}
        onJoin={join}
        onLook={!already && invite.role === "viewer" ? look : undefined}
      />
    </div>
  );
}
