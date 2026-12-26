/**
 * Asks someone who is signed in whether they want to be in the trip's group, like the question a
 * chat app asks for a group link. Nobody is added by only opening a link.
 */
import { useState } from "react";
import { primaryButton, RoleChip, ROLE_EXPLAINED, secondaryButton } from "@/components/more/ui";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { UserAvatar } from "@/components/UserAvatar";
import type { InvitePreview } from "@/lib/api-client";
import { formatDateRange } from "@/lib/trips";

export function JoinDialog({
  invite,
  open,
  onClose,
  onJoin,
  onLook,
}: {
  invite: InvitePreview;
  open: boolean;
  onClose: () => void;
  /** Resolves once they're in, or when it didn't work and they were told. */
  onJoin: () => Promise<void>;
  /** Only with a view-only link, which opens the trip without joining too. */
  onLook?: (() => void) | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const upgrade = invite.myRole !== null;
  const people = `${invite.memberCount} ${invite.memberCount === 1 ? "person" : "people"}`;

  async function join() {
    setBusy(true);
    try {
      await onJoin();
    } finally {
      setBusy(false);
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <AlertDialogContent
        // On a phone held sideways the question and what it means stand side by side, so that all
        // the answers fit on the screen.
        className="max-h-[calc(var(--page-height)-2rem)] max-w-[calc(var(--page-width)-2rem)] overflow-y-auto rounded-2xl outline-none *:min-w-0 low:max-w-[min(42rem,calc(var(--page-width)-2rem))] low:grid-cols-2 low:p-4 sm:max-w-md"
        // It opens by itself, without a button that was pressed: take the keyboard along.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus({ preventScroll: true });
        }}
      >
        <div className="flex flex-col items-center text-center">
          <UserAvatar
            name={invite.inviterName}
            url={invite.inviterAvatarUrl}
            className="size-14 text-base low:size-10 low:text-sm"
          />
          <AlertDialogTitle className="mt-3 max-w-full break-words font-display text-xl leading-tight">
            {upgrade ? `Get edit access to “${invite.title}”?` : `Join “${invite.title}”?`}
          </AlertDialogTitle>
          <AlertDialogDescription className="mt-2 max-w-full break-words">
            {upgrade
              ? "You're already in this trip's group. This link also lets you change the trip."
              : `${invite.inviterName} invited you to this trip's group.`}
          </AlertDialogDescription>
          <p className="mt-1 text-sm text-muted-foreground">
            {people} · {formatDateRange(invite.startDate, invite.endDate)}
          </p>
        </div>
        <div className="rounded-xl bg-secondary p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            {upgrade ? "You'll be able to:" : "You'll join as:"} <RoleChip role={invite.role} />
          </p>
          <p className="mt-1.5 text-muted-foreground">{ROLE_EXPLAINED[invite.role]}</p>
          {!upgrade && (
            <p className="mt-1.5 text-muted-foreground">
              Everyone in the group can see your name and picture.
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 low:col-span-2 low:flex-row low:*:flex-1">
          <button
            type="button"
            className={primaryButton}
            disabled={busy}
            onClick={() => void join()}
          >
            {busy ? "Joining…" : upgrade ? "Get edit access" : "Join group"}
          </button>
          {onLook && (
            <button type="button" className={secondaryButton} disabled={busy} onClick={onLook}>
              Just look, don&apos;t join
            </button>
          )}
          <button
            type="button"
            className="min-h-11 rounded-full px-5 text-sm font-semibold text-muted-foreground disabled:opacity-50"
            disabled={busy}
            onClick={onClose}
          >
            Not now
          </button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
