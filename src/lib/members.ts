/** The people on a trip, in the order and words the screens show them. */
import type { Member, TripRole } from "@/lib/model";

const ORDER: Record<TripRole, number> = { owner: 0, editor: 1, viewer: 2 };

/** The admins first, then who can edit, then who can view; by name within each. */
export function sortMembers(members: Member[]): Member[] {
  const main = mainAdmin(members);
  return [...members].sort(
    (a, b) =>
      Number(b === main) - Number(a === main) ||
      ORDER[a.role] - ORDER[b.role] ||
      a.name.localeCompare(b.name),
  );
}

const adminsOf = (members: Member[]) => members.filter((m) => m.role === "owner");

/** Who chooses the admins. A copy saved before a trip could have several doesn't say: it has one. */
export function mainAdmin(members: Member[]): Member | undefined {
  return members.find((m) => m.mainAdmin) ?? adminsOf(members)[0];
}

/** Who becomes the main admin when that person goes: the longest in the group. As on the server. */
export function nextMainAdmin(members: Member[]): Member | undefined {
  const main = mainAdmin(members);
  return adminsOf(members)
    .filter((m) => m !== main)
    .sort((a, b) => a.joinedAt - b.joinedAt || (a.userId < b.userId ? -1 : 1))[0];
}

/** Told apart only once there are several: a lone admin is simply the admin. */
export function isMarkedMain(members: Member[], member: Member): boolean {
  return adminsOf(members).length > 1 && member === mainAdmin(members);
}

/** What one person may do about another. The server checks the same. */
export function mayManage(members: Member[], myUserId: string, member: Member) {
  const admin = members.some((m) => m.userId === myUserId && m.role === "owner");
  const main = mainAdmin(members)?.userId === myUserId;
  const somebodyElse = member.userId !== myUserId;
  return {
    /** Whether they can edit or only view. */
    access: admin && somebodyElse && member.role !== "owner",
    /** Whether they are an admin. */
    admin: main && somebodyElse,
    remove: somebodyElse && (main || (admin && member.role !== "owner")),
  };
}

/** "Only the group's admin, Alex, can …": the names while they are few. */
export function adminsLine(members: Member[]): string {
  const names = adminsOf(sortMembers(members)).map((m) => m.name);
  const who = names.length > 1 ? "Only the group's admins" : "Only the group's admin";
  return names.length === 0 || names.length > NAMES_SHOWN ? who : `${who}, ${list.format(names)},`;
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
