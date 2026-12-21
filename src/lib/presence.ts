import type { Member } from "@/lib/model";

export const PRESENCE_WINDOW_MS = 60_000;

/** Other members who changed something in the last minute. */
export function activeEditors(members: Member[], myUserId: string, now = Date.now()): Member[] {
  return members.filter(
    (m) =>
      m.userId !== myUserId &&
      m.role !== "viewer" &&
      m.lastActiveAt !== null &&
      now - m.lastActiveAt <= PRESENCE_WINDOW_MS,
  );
}

/** "Mei is editing", "Mei and Sam are editing", "Mei, Sam and 2 others are editing". */
export function presenceLine(editors: Member[]): string | null {
  const names = editors.map((m) => m.name.split(" ")[0] ?? m.name);
  if (names.length === 0) return null;
  if (names.length === 1) return `${names[0]} is editing`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are editing`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} other${names.length - 2 === 1 ? "" : "s"} are editing`;
}
