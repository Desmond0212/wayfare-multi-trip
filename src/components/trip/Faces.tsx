/** Pictures of the first few people in a group, side by side with their edges overlapping. */
import { UserAvatar } from "@/components/UserAvatar";
import type { Member } from "@/lib/model";
import { cn } from "@/lib/utils";

const SHOWN = 4;

export function Faces({
  people,
  small = false,
  total = 0,
}: {
  people: Pick<Member, "userId" | "name" | "avatarUrl">[];
  small?: boolean;
  /** Given to count, after the pictures, the people without one here. */
  total?: number;
}) {
  return (
    // Overlapping no further than their own rim, so nobody's initials are cut off.
    <span className={cn("flex shrink-0", small ? "-space-x-0.5" : "-space-x-1")}>
      {people.slice(0, SHOWN).map((p) => (
        <UserAvatar
          key={p.userId}
          name={p.name}
          url={p.avatarUrl}
          className={small ? "size-6 border text-[0.55rem]" : "size-8 text-[0.7rem]"}
        />
      ))}
      {total > SHOWN && (
        <span className="ml-2 self-center text-sm font-semibold">+{total - SHOWN}</span>
      )}
    </span>
  );
}
