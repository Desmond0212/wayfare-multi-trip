/** The screen an invite link opens: what the trip is, who invited you, and the access you'd get. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CalendarDays, Link2Off, MapPin, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { primaryButton, RoleChip, ROLE_EXPLAINED, secondaryButton } from "@/components/more/ui";
import { UserAvatar } from "@/components/UserAvatar";
import { Skeleton } from "@/components/ui/skeleton";
import { acceptInvite, HttpError, previewInvite } from "@/lib/api-client";
import { flagEmoji, formatDateRange } from "@/lib/trips";

const RANK = { viewer: 0, editor: 1, owner: 2 } as const;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function JoinInvite({ token }: { token: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const preview = useQuery({
    queryKey: ["invite", token],
    queryFn: () => previewInvite(token),
    retry: (count, error) => !(error instanceof HttpError && error.status < 500) && count < 2,
  });

  if (preview.isPending) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading invite">
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-12 w-full rounded-full" />
      </div>
    );
  }

  if (preview.isError) {
    const dead = preview.error instanceof HttpError && preview.error.status < 500;
    return (
      <div className="rounded-2xl border border-border bg-card p-6 text-center shadow-card">
        <Link2Off className="mx-auto size-8 text-muted-foreground" aria-hidden />
        <h2 className="mt-3 font-display text-xl font-semibold">
          {dead ? "This link doesn't work" : "Couldn't open the invite"}
        </h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
          {dead
            ? "It may have been turned off or replaced with a new one. Ask the person who sent it for a fresh link."
            : "Check your connection and try again."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {!dead && (
            <button type="button" className={primaryButton} onClick={() => void preview.refetch()}>
              Try again
            </button>
          )}
          <Link to="/" className={secondaryButton}>
            Your trips
          </Link>
        </div>
      </div>
    );
  }

  const invite = preview.data;
  const already = invite.myRole !== null;
  const upgrade = already && RANK[invite.role] > RANK[invite.myRole!];

  async function join() {
    setBusy(true);
    try {
      const { tripId } = await acceptInvite(token);
      await queryClient.invalidateQueries({ queryKey: ["trips"] });
      await navigate({ to: "/trips/$tripId", params: { tripId } });
    } catch {
      toast.error("Couldn't join right now. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <article className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="bg-primary px-5 py-5 text-primary-foreground">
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
        <dl className="grid grid-cols-1 gap-3 p-5 text-sm min-[400px]:grid-cols-2">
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

      <div className="flex flex-col gap-2 min-[400px]:flex-row">
        {already && !upgrade ? (
          <Link
            to="/trips/$tripId"
            params={{ tripId: invite.tripId }}
            className={`${primaryButton} min-[400px]:flex-1`}
          >
            Open trip
          </Link>
        ) : (
          <button
            type="button"
            className={`${primaryButton} min-[400px]:flex-1`}
            disabled={busy}
            onClick={() => void join()}
          >
            {busy ? "Joining…" : upgrade ? "Get edit access" : "Join trip"}
          </button>
        )}
        <Link to="/" className={`${secondaryButton} min-[400px]:flex-1`}>
          Not now
        </Link>
      </div>
    </div>
  );
}
