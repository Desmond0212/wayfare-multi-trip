/** The people on a trip, in the order and words the screens show them. */
import type { Member, TripRole } from "@/lib/model";

const ORDER: Record<TripRole, number> = { owner: 0, editor: 1, viewer: 2 };

/** Owner first, then who can edit, then who can view; by name within each. */
export function sortMembers(members: Member[]): Member[] {
  return [...members].sort((a, b) => ORDER[a.role] - ORDER[b.role] || a.name.localeCompare(b.name));
}

const NAMES_SHOWN = 3;
const list = new Intl.ListFormat("en-GB", { type: "conjunction" });

/**
 * "Mei, Sam and you", the way a group chat names its people under its title. `people` may be
 * only the first few of `total`: the rest are counted.
 */
export function groupLine(
  people: Pick<Member, "userId" | "name">[],
  myUserId: string,
  total = people.length,
): string {
  if (total <= 1) return "Just you";
  const names = people
    .filter((p) => p.userId !== myUserId)
    .slice(0, NAMES_SHOWN)
    .map((p) => p.name.split(" ")[0] || p.name);
  const more = total - 1 - names.length;
  return list.format([
    ...names,
    ...(more > 0 ? [`${more} other${more === 1 ? "" : "s"}`] : []),
    "you",
  ]);
}
