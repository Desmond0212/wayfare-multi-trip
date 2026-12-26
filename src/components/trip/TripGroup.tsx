/**
 * Who is on the trip, like the people in a group chat: their pictures and names on the trip's
 * home, and the full list behind a tap. Only for looking; changing access is on the Share screen.
 */
import { Link } from "@tanstack/react-router";
import { ChevronRight, Link2, Users } from "lucide-react";
import { useState } from "react";
import { RoleChip, secondaryButton } from "@/components/more/ui";
import { useTrip } from "@/components/trip/TripContext";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Faces } from "@/components/trip/Faces";
import { UserAvatar } from "@/components/UserAvatar";
import { groupLine, sortMembers } from "@/lib/members";
import { activeEditors } from "@/lib/presence";
import { cn } from "@/lib/utils";

const joined = (ms: number) =>
  new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** The group on the trip's home: faces and names. Opens the full list. */
export function TripGroup() {
  const { trip, me } = useTrip();
  const [open, setOpen] = useState(false);
  if (trip.guest || trip.members.length === 0) return null;
  const line = groupLine(trip.members, me.user.id);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`People on this trip: ${line}`}
        className="-ml-1 flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-full pl-1 pr-2 text-left hover:bg-white/10"
      >
        <Faces people={trip.members} />
        <span className="min-w-0 truncate text-sm font-semibold">{line}</span>
        <ChevronRight className="size-4 shrink-0 opacity-80" aria-hidden />
      </button>
      <GroupSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function GroupSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { trip, tripId, me } = useTrip();
  const editing = new Set(activeEditors(trip.members, me.user.id).map((m) => m.userId));
  const owner = trip.members.find((m) => m.role === "owner");
  const count = trip.members.length;
  return (
    <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
      <SheetContent
        side="bottom"
        className="mx-auto flex max-h-[90svh] max-w-xl flex-col rounded-t-3xl pb-safe"
      >
        <SheetHeader className="px-8 sm:pl-0">
          <SheetTitle>Trip group</SheetTitle>
          <SheetDescription>
            {count === 1 ? "1 person" : `${count} people`} on {trip.trip?.title ?? "this trip"}
          </SheetDescription>
        </SheetHeader>
        <ul
          className="mt-1 min-h-0 flex-1 divide-y divide-border overflow-y-auto"
          aria-label="People on this trip"
        >
          {sortMembers(trip.members).map((member) => (
            <li key={member.userId} className="flex items-center gap-3 py-3">
              <UserAvatar name={member.name} url={member.avatarUrl} className="size-10" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {member.name}
                  {member.userId === me.user.id && (
                    <span className="text-muted-foreground"> (you)</span>
                  )}
                </p>
                <p
                  className={cn(
                    "truncate text-xs",
                    editing.has(member.userId)
                      ? "font-semibold text-primary"
                      : "text-muted-foreground",
                  )}
                >
                  {editing.has(member.userId) ? "Editing now" : `Joined ${joined(member.joinedAt)}`}
                </p>
              </div>
              <RoleChip role={member.role} />
            </li>
          ))}
          {trip.viewLinkOn && (
            <li className="flex items-center gap-3 py-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-muted-foreground">
                <Link2 className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">Anyone with the view-only link</p>
                <p className="text-xs text-muted-foreground">
                  They can look without signing in, so their names aren&apos;t here.
                </p>
              </div>
              <RoleChip role="viewer" />
            </li>
          )}
        </ul>
        <div className="mt-2 shrink-0 border-t border-border py-3">
          {trip.myRole === "owner" ? (
            <Link
              to="/trips/$tripId/share"
              params={{ tripId }}
              className={cn(secondaryButton, "w-full")}
            >
              <Users className="size-4" aria-hidden /> Invite people or change access
            </Link>
          ) : (
            <p className="text-sm text-muted-foreground">
              Only the owner{owner ? `, ${owner.name},` : ""} can invite people or change what they
              can do.
            </p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
