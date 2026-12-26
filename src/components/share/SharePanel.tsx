/** Who's on the trip, what they can do, and the invite links (for the group's admins only). */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Copy, Link2, LogOut, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { RemoveButton } from "@/components/share/RemoveButton";
import { LAST_ADMIN, linksQuery, useGroupAdmin } from "@/components/share/use-group-admin";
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
  HttpError,
  leaveTrip,
  previewInvite,
  revokeInviteLink,
  type LinkRole,
} from "@/lib/api-client";
import {
  adminsLine,
  isMarkedMain,
  mainAdmin,
  mayManage,
  nextMainAdmin,
  sortMembers,
} from "@/lib/members";
import { forgetLinkToken, inviteUrl, rememberLinkToken, savedLinkToken } from "@/lib/invite-links";
import type { Member, TripRole } from "@/lib/model";
import { clearMemberCopy, getTripStore } from "@/lib/trip-store";
import { cn } from "@/lib/utils";

const quietButton = "min-h-11 rounded-full px-3 text-sm font-semibold text-primary";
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
  const isAdmin = myRole === "owner";
  return (
    <div className="space-y-4">
      <div className="fold-split grid gap-4 *:min-w-0 sm:grid-cols-2">
        <Members tripId={tripId} members={members} myUserId={myUserId} />
        {isAdmin ? (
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
              {adminsLine(members)} can add or remove people, or change who can edit.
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

export function LeaveButton({ tripId, successor }: { tripId: string; successor?: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  return (
    <ConfirmButton
      className={cn(dangerButton, "mt-4 w-full")}
      title="Leave this trip?"
      description={`It disappears from your trips. You'd need an invite link to come back.${
        successor ? ` ${successor} becomes the main admin.` : ""
      }`}
      confirmLabel="Leave trip"
      onConfirm={async () => {
        try {
          await leaveTrip(tripId);
        } catch (error) {
          const code = error instanceof HttpError ? error.code : "";
          // Already out: an admin was quicker, or only the answer to the last tap got lost.
          if (code !== "trip-not-found") {
            if (code === "last-admin") toast.error(`${LAST_ADMIN} Or delete the trip under More.`);
            else failed();
            void getTripStore(tripId).refresh();
            return;
          }
        }
        await queryClient.invalidateQueries({ queryKey: ["trips"] });
        await navigate({ to: "/" });
        clearMemberCopy(tripId);
      }}
    >
      <LogOut className="size-4" aria-hidden /> Leave trip
    </ConfirmButton>
  );
}

function Members({
  tripId,
  members,
  myUserId,
}: {
  tripId: string;
  members: Member[];
  myUserId: string;
}) {
  const admin = useGroupAdmin(tripId);
  const next = nextMainAdmin(members);

  return (
    <Section title={`People (${members.length})`} id="share-members">
      <ul className="divide-y divide-border">
        {sortMembers(members).map((member) => {
          const isMe = member.userId === myUserId;
          const may = mayManage(members, myUserId, member);
          // One admin is always left: whoever steps down has another one beside them.
          const mayStepDown = isMe && member.role === "owner" && next !== undefined;
          const busy = admin.busyId === member.userId;
          return (
            <li key={member.userId} className="py-3 first:pt-0 last:pb-0">
              {/* With very large text the access goes on a line of its own. */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <UserAvatar name={member.name} url={member.avatarUrl} className="size-10" />
                <p className="min-w-16 flex-1 truncate font-medium">
                  {member.name}
                  {isMe && <span className="text-muted-foreground"> (you)</span>}
                </p>
                {!may.access && (
                  <span className="ml-auto flex shrink-0">
                    <RoleChip role={member.role} main={isMarkedMain(members, member)} />
                  </span>
                )}
              </div>
              {(may.access || may.admin || may.remove || mayStepDown) && (
                <div
                  className={cn(
                    "mt-2 flex flex-wrap items-center gap-2",
                    // In line with the name: a button without an outline starts further in. Very
                    // large text needs the width more.
                    may.access ? "pl-[min(3.25rem,52px)]" : "-mt-1 pl-[min(2.5rem,40px)]",
                  )}
                >
                  {may.access && (
                    <>
                      <label htmlFor={`role-${member.userId}`} className="sr-only">
                        Access for {member.name}
                      </label>
                      <select
                        id={`role-${member.userId}`}
                        value={member.role}
                        disabled={busy}
                        onChange={(e) => void admin.setRole(member, e.target.value as LinkRole)}
                        className={cn(inputClass, "w-auto")}
                      >
                        <option value="editor">Can edit</option>
                        <option value="viewer">Can view</option>
                      </select>
                    </>
                  )}
                  {may.admin && member.role !== "owner" && (
                    <ConfirmButton
                      className={quietButton}
                      destructive={false}
                      disabled={busy}
                      title={`Make ${member.name} an admin?`}
                      description="They can then add and remove people and change who can edit, like you. Only you choose the admins and can delete the trip."
                      confirmLabel="Make admin"
                      onConfirm={() => admin.makeAdmin(member)}
                    >
                      Make admin
                    </ConfirmButton>
                  )}
                  {may.admin && member.role === "owner" && (
                    <ConfirmButton
                      className={quietButton}
                      disabled={busy}
                      title={`Dismiss ${member.name} as admin?`}
                      description="They stay in the group and can still edit the trip, but no longer add or remove people."
                      confirmLabel="Dismiss as admin"
                      onConfirm={() => admin.dismiss(member)}
                    >
                      Dismiss as admin
                    </ConfirmButton>
                  )}
                  {mayStepDown && (
                    <ConfirmButton
                      className={quietButton}
                      disabled={busy}
                      title="Stop being an admin?"
                      description={`You stay in the group and can still edit the trip, but no longer add or remove people.${
                        member === mainAdmin(members) ? ` ${next.name} becomes the main admin.` : ""
                      }`}
                      confirmLabel="Stop being an admin"
                      onConfirm={() => admin.stepDown(member)}
                    >
                      Stop being an admin
                    </ConfirmButton>
                  )}
                  {may.remove && (
                    <RemoveButton
                      member={member}
                      className="min-h-11 rounded-full px-3 text-sm font-semibold text-destructive"
                      disabled={busy}
                      onRemove={() => admin.remove(member)}
                    >
                      Remove
                    </RemoveButton>
                  )}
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
    body: "Anyone with this link can see the plan, places, notes, photos and the name of the admin who made it, without signing in. They don't see the group, comments, checklists or arrival cards.",
    share: "See",
  },
};

function InviteLinks({ tripId, title }: { tripId: string; title: string }) {
  // Another admin may turn a link off, or make a new one, while this is on the screen.
  const links = useQuery({ ...linksQuery(tripId), refetchInterval: 10_000 });
  return (
    <Section
      title="Invite links"
      id="share-links"
      description="Send a link to friends to add them to the group. Only send the edit link to people you trust with the plan."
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
            checkedAt={links.dataUpdatedAt}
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
  checkedAt,
  onChange,
}: {
  tripId: string;
  title: string;
  role: LinkRole;
  /** null while unknown (loading or offline). */
  active: boolean | null;
  /** When the server last said which links are on. */
  checkedAt: number;
  onChange: () => void;
}) {
  const [token, setToken] = useState(() => savedLinkToken(tripId, role));
  const [busy, setBusy] = useState(false);
  const shown = active === false ? null : token;
  // Another device may have replaced the link kept here since. The list of links can't tell: it
  // only says that there is one, so the link itself is tried each time the list is read again.
  useEffect(() => {
    if (!token) return;
    previewInvite(token).catch((error: unknown) => {
      if (!(error instanceof HttpError && error.status === 404)) return;
      if (savedLinkToken(tripId, role) === token) forgetLinkToken(tripId, role);
      setToken((now) => (now === token ? null : now));
    });
  }, [tripId, role, token, checkedAt]);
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
