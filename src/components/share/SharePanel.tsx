/** Who's on the trip, what they can do, and the invite links (owner only). */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Copy, Link2, LogOut, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  ConfirmButton,
  dangerButton,
  inputClass,
  primaryButton,
  RoleChip,
  ROLE_EXPLAINED,
  secondaryButton,
  Section,
} from "@/components/more/ui";
import { UserAvatar } from "@/components/UserAvatar";
import {
  createInviteLink,
  leaveTrip,
  listInviteLinks,
  removeMember,
  revokeInviteLink,
  setMemberRole,
  transferTrip,
  type LinkRole,
} from "@/lib/api-client";
import { sortMembers } from "@/lib/members";
import { forgetLinkToken, inviteUrl, rememberLinkToken, savedLinkToken } from "@/lib/invite-links";
import type { Member, TripRole } from "@/lib/model";
import { getTripStore } from "@/lib/trip-store";
import { cn } from "@/lib/utils";

const failed = () => toast.error("That didn't go through. Check your connection and try again.");

export function SharePanel({
  tripId,
  title,
  members,
  myRole,
  myUserId,
}: {
  tripId: string;
  title: string;
  members: Member[];
  myRole: TripRole | null;
  myUserId: string;
}) {
  const isOwner = myRole === "owner";
  return (
    <div className="space-y-4">
      <div className="fold-split grid gap-4 sm:grid-cols-2">
        <Members tripId={tripId} members={members} isOwner={isOwner} myUserId={myUserId} />
        {isOwner ? (
          <InviteLinks tripId={tripId} title={title} />
        ) : (
          <Section title="Your access">
            <div className="flex items-center gap-2">
              {myRole && <RoleChip role={myRole} />}
              <p className="text-sm text-muted-foreground">
                {myRole ? ROLE_EXPLAINED[myRole] : ""}
              </p>
            </div>
            <p className="mt-3 text-sm text-muted-foreground">
              Only the owner can invite people or change who can edit.
            </p>
            <LeaveButton tripId={tripId} />
          </Section>
        )}
      </div>
      <Section title="What each role can do">
        <dl className="space-y-3 text-sm">
          {(["owner", "editor", "viewer"] as const).map((role) => (
            <div
              key={role}
              className="flex flex-col gap-1 xs:min-[420px]:flex-row xs:min-[420px]:gap-3"
            >
              <dt className="w-24 shrink-0">
                <RoleChip role={role} />
              </dt>
              <dd className="text-muted-foreground">{ROLE_EXPLAINED[role]}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </div>
  );
}

export function LeaveButton({ tripId }: { tripId: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <ConfirmButton
      className={cn(dangerButton, "mt-4 w-full")}
      title="Leave this trip?"
      description="It disappears from your trips. You'd need a new invite link to come back."
      confirmLabel="Leave trip"
      onConfirm={async () => {
        try {
          await leaveTrip(tripId);
        } catch {
          failed();
          return;
        }
        await queryClient.invalidateQueries({ queryKey: ["trips"] });
        await navigate({ to: "/" });
      }}
    >
      <LogOut className="size-4" aria-hidden /> Leave trip
    </ConfirmButton>
  );
}

function Members({
  tripId,
  members,
  isOwner,
  myUserId,
}: {
  tripId: string;
  members: Member[];
  isOwner: boolean;
  myUserId: string;
}) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const sorted = sortMembers(members);
  const links = useQuery({ ...linksQuery(tripId), enabled: isOwner });
  const linkOn = (links.data?.links.length ?? 0) > 0;

  async function run(userId: string, work: () => Promise<unknown>) {
    setBusyId(userId);
    try {
      await work();
      await getTripStore(tripId).refresh();
      await queryClient.invalidateQueries({ queryKey: ["trips"] });
    } catch {
      failed();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <Section title={`People (${members.length})`} id="share-members">
      <ul className="divide-y divide-border">
        {sorted.map((member) => {
          const isMe = member.userId === myUserId;
          const manage = isOwner && !isMe && member.role !== "owner";
          return (
            <li key={member.userId} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-center gap-3">
                <UserAvatar name={member.name} url={member.avatarUrl} className="size-10" />
                <p className="min-w-0 flex-1 truncate font-medium">
                  {member.name}
                  {isMe && <span className="text-muted-foreground"> (you)</span>}
                </p>
                {!manage && <RoleChip role={member.role} />}
              </div>
              {manage && (
                <div className="mt-2 flex flex-wrap items-center gap-2 pl-[3.25rem]">
                  <label htmlFor={`role-${member.userId}`} className="sr-only">
                    Access for {member.name}
                  </label>
                  <select
                    id={`role-${member.userId}`}
                    value={member.role}
                    disabled={busyId === member.userId}
                    onChange={(e) =>
                      void run(member.userId, () =>
                        setMemberRole(tripId, member.userId, e.target.value as LinkRole),
                      )
                    }
                    className={cn(inputClass, "w-auto")}
                  >
                    <option value="editor">Can edit</option>
                    <option value="viewer">Can view</option>
                  </select>
                  <ConfirmButton
                    className="min-h-11 rounded-full px-3 text-sm font-semibold text-primary"
                    destructive={false}
                    disabled={busyId === member.userId}
                    title={`Make ${member.name} the owner?`}
                    description="They get full control, including deleting the trip. You stay on the trip and can still edit."
                    confirmLabel="Make owner"
                    onConfirm={() => run(member.userId, () => transferTrip(tripId, member.userId))}
                  >
                    Make owner
                  </ConfirmButton>
                  <ConfirmButton
                    className="min-h-11 rounded-full px-3 text-sm font-semibold text-destructive"
                    disabled={busyId === member.userId}
                    title={`Remove ${member.name}?`}
                    description={
                      linkOn
                        ? "They lose access to this trip straight away. An invite link that's still on would let them back in, so make a new one if they have it."
                        : "They lose access to this trip straight away. You can invite them again later."
                    }
                    confirmLabel="Remove"
                    onConfirm={() => run(member.userId, () => removeMember(tripId, member.userId))}
                  >
                    Remove
                  </ConfirmButton>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

const LINK_TEXT: Record<LinkRole, { title: string; body: string; share: string }> = {
  editor: {
    title: "Plan together",
    body: "For people who plan with you. They sign in, join the group and can edit the trip.",
    share: "Join",
  },
  viewer: {
    title: "View only",
    body: "Anyone with this link can see the plan, places, notes, photos and your name, without signing in. They don't see the group, comments, checklists or arrival cards.",
    share: "See",
  },
};

const linksQuery = (tripId: string) => ({
  queryKey: ["invite-links", tripId],
  queryFn: () => listInviteLinks(tripId),
});

function InviteLinks({ tripId, title }: { tripId: string; title: string }) {
  const links = useQuery(linksQuery(tripId));
  return (
    <Section
      title="Invite links"
      id="share-links"
      description="Send a link to friends. Only send the edit link to people you trust with the plan."
    >
      {links.isError && (
        <p className="mb-3 text-sm text-muted-foreground">
          Couldn&apos;t check which links are on. You may be offline.
        </p>
      )}
      <div className="space-y-3">
        {(["editor", "viewer"] as const).map((role) => (
          <InviteLinkCard
            key={role}
            tripId={tripId}
            title={title}
            role={role}
            active={links.data?.links.some((l) => l.role === role) ?? null}
            onChange={() => void links.refetch()}
          />
        ))}
      </div>
    </Section>
  );
}

function InviteLinkCard({
  tripId,
  title,
  role,
  active,
  onChange,
}: {
  tripId: string;
  title: string;
  role: LinkRole;
  /** null while unknown (loading or offline). */
  active: boolean | null;
  onChange: () => void;
}) {
  const [token, setToken] = useState(() => savedLinkToken(tripId, role));
  const [busy, setBusy] = useState(false);
  const shown = active === false ? null : token;
  const url = shown ? inviteUrl(shown) : null;

  async function makeLink() {
    setBusy(true);
    try {
      const created = await createInviteLink(tripId, role);
      rememberLinkToken(tripId, role, created.token);
      setToken(created.token);
      onChange();
    } catch {
      failed();
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    try {
      await revokeInviteLink(tripId, role);
    } catch {
      failed();
      return;
    }
    forgetLinkToken(tripId, role);
    setToken(null);
    onChange();
  }

  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <div className="flex items-center gap-2">
        <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <p className="flex-1 font-semibold">{LINK_TEXT[role].title}</p>
        <RoleChip role={role} />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{LINK_TEXT[role].body}</p>

      {url ? (
        <>
          <label htmlFor={`link-${role}`} className="sr-only">
            {LINK_TEXT[role].title} link
          </label>
          <input
            id={`link-${role}`}
            readOnly
            value={url}
            onFocus={(e) => e.target.select()}
            className={cn(inputClass, "mt-3 font-mono text-xs sm:text-xs")}
          />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              className={primaryButton}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  toast.success("Link copied");
                } catch {
                  toast.error("Couldn't copy. Press and hold the link to copy it.");
                }
              }}
            >
              <Copy className="size-4" aria-hidden /> Copy
            </button>
            {typeof navigator !== "undefined" && "share" in navigator && (
              <button
                type="button"
                className={secondaryButton}
                onClick={() =>
                  void navigator
                    .share({ title, text: `${LINK_TEXT[role].share} “${title}” on Wayfare`, url })
                    .catch(() => undefined)
                }
              >
                <Share2 className="size-4" aria-hidden /> Share
              </button>
            )}
          </div>
        </>
      ) : active ? (
        <p className="mt-3 rounded-lg bg-secondary px-3 py-2 text-sm">
          Active — make a new link to copy it here.
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-2">
        {active || url ? (
          <>
            <ConfirmButton
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-primary"
              destructive={false}
              disabled={busy}
              title="Make a new link?"
              description={`The current link stops working${role === "viewer" ? ", also for people looking without an account" : ""}. People who already joined keep their access.`}
              confirmLabel="New link"
              onConfirm={makeLink}
            >
              New link
            </ConfirmButton>
            <ConfirmButton
              className="min-h-11 rounded-full px-3 text-sm font-semibold text-destructive"
              title="Turn off this link?"
              description={
                role === "viewer"
                  ? "Nobody can open the trip with it anymore. People who already joined keep their access."
                  : "Nobody new can join with it. People who already joined keep their access."
              }
              confirmLabel="Turn off"
              onConfirm={turnOff}
            >
              Turn off
            </ConfirmButton>
          </>
        ) : (
          <button
            type="button"
            className={cn(secondaryButton, "mt-1")}
            disabled={busy || active === null}
            onClick={() => void makeLink()}
          >
            {busy ? "Making link…" : "Create link"}
          </button>
        )}
      </div>
    </div>
  );
}
