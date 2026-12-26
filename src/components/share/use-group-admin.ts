/** What the group's admin does to the people on a trip, wherever their names are listed. */
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  HttpError,
  listInviteLinks,
  removeMember,
  setMemberRole,
  transferTrip,
} from "@/lib/api-client";
import { forgetLinkToken } from "@/lib/invite-links";
import type { LinkRole, Member, MemberChange } from "@/lib/model";
import { getTripStore } from "@/lib/trip-store";

export const linksQuery = (tripId: string) => ({
  queryKey: ["invite-links", tripId],
  queryFn: () => listInviteLinks(tripId),
});

type Links = Awaited<ReturnType<typeof listInviteLinks>>;

export function useGroupAdmin(tripId: string) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  /** Everyone's list, the trip cards and the links on this device all follow a change. */
  async function change(
    member: Member,
    work: () => Promise<Partial<MemberChange>>,
    done: string,
    aboutLinks = "",
  ) {
    setBusyId(member.userId);
    try {
      const { linksOff = [] } = await work();
      for (const role of linksOff) forgetLinkToken(tripId, role);
      queryClient.setQueryData<Links>(
        ["invite-links", tripId],
        (now) => now && { links: now.links.filter((link) => !linksOff.includes(link.role)) },
      );
      toast.success(done, linksOff.length ? { description: aboutLinks } : {});
    } catch (error) {
      if (error instanceof HttpError && error.code === "member-not-found")
        toast(`${member.name} isn't in the group anymore.`);
      else toast.error("That didn't go through. Check your connection and try again.");
      // Only the answer may have got lost: the links could be off all the same.
      void queryClient.invalidateQueries({ queryKey: ["invite-links", tripId] });
    } finally {
      setBusyId(null);
    }
    void getTripStore(tripId).refresh();
    void queryClient.invalidateQueries({ queryKey: ["trips"] });
  }

  return {
    busyId,
    setRole: (member: Member, role: LinkRole) =>
      change(
        member,
        () => setMemberRole(tripId, member.userId, role),
        role === "editor" ? `${member.name} can edit now` : `${member.name} can only view now`,
        "The edit link is turned off too, as it would let them edit again.",
      ),
    makeAdmin: (member: Member) =>
      change(
        member,
        () => transferTrip(tripId, member.userId),
        `${member.name} is the group's admin now`,
      ),
    remove: (member: Member) =>
      change(
        member,
        () => removeMember(tripId, member.userId),
        `${member.name} is out of the group`,
        "The invite links are turned off too. Make a new one to add somebody.",
      ),
  };
}
