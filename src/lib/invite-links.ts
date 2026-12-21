/**
 * Invite links are stored on the server only as hashes, so a link can be copied again only on
 * the device that created it. This keeps those tokens per trip in localStorage.
 */
import type { LinkRole } from "@/lib/api-client";

const PREFIX = "wayfare:links:";

type Saved = Partial<Record<LinkRole, string>>;

function read(tripId: string): Saved {
  if (typeof window === "undefined") return {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(PREFIX + tripId) ?? "{}");
    if (!parsed || typeof parsed !== "object") return {};
    const out: Saved = {};
    for (const role of ["editor", "viewer"] as const) {
      const token = (parsed as Record<string, unknown>)[role];
      if (typeof token === "string") out[role] = token;
    }
    return out;
  } catch {
    return {};
  }
}

function write(tripId: string, saved: Saved) {
  try {
    window.localStorage.setItem(PREFIX + tripId, JSON.stringify(saved));
  } catch {
    // Storage blocked: the link still works, it just can't be copied again later.
  }
}

export function savedLinkToken(tripId: string, role: LinkRole): string | null {
  return read(tripId)[role] ?? null;
}

export function rememberLinkToken(tripId: string, role: LinkRole, token: string) {
  write(tripId, { ...read(tripId), [role]: token });
}

export function forgetLinkToken(tripId: string, role: LinkRole) {
  const saved = read(tripId);
  delete saved[role];
  write(tripId, saved);
}

export function inviteUrl(token: string, origin = window.location.origin): string {
  return `${origin}/join/${token}`;
}

/** The token from a pasted invite link, or the text itself when it already looks like one. */
export function tokenFromInput(input: string): string | null {
  const text = input.trim();
  const match = /\/join\/([A-Za-z0-9_-]{20,100})/.exec(text);
  if (match) return match[1]!;
  return /^[A-Za-z0-9_-]{20,100}$/.test(text) ? text : null;
}
