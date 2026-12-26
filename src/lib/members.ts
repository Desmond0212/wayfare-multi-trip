/** The people on a trip, in the order and words the screens show them. */
import type { Member, TripRole } from "@/lib/model";

const ORDER: Record<TripRole, number> = { owner: 0, editor: 1, viewer: 2 };

/** The admin first, then who can edit, then who can view; by name within each. */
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
  const shown = people.filter((p) => p.userId !== myUserId).slice(0, NAMES_SHOWN);
  const first = (name: string) => name.split(" ")[0] || name;
  // Two people with the same first name are told apart by their whole names.
  const names = shown.map((p) =>
    shown.some((other) => other !== p && first(other.name) === first(p.name))
      ? p.name
      : first(p.name),
  );
  const more = total - 1 - names.length;
  return list.format([
    ...names,
    ...(more > 0 ? [`${more} other${more === 1 ? "" : "s"}`] : []),
    "you",
  ]);
}
