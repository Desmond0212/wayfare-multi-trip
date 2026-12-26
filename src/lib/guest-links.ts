/**
 * View-only links opened on this device without an account, so that the trip opens again without
 * going back to the message the link came in. Nothing about the person is kept, here or on the
 * server. Signing out removes them like everything else that starts with "wayfare:".
 */
const KEY = "wayfare:guest-links";

const listeners = new Set<() => void>();

/** Tells when a link was kept or forgotten here. Returns a stop function. */
export function onGuestLinks(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Used while the browser blocks storage: the link then lasts until the page is closed. */
let unsaved: Record<string, string> = {};

function read(): Record<string, string> {
  if (typeof window === "undefined") return {};
  return { ...stored(), ...unsaved };
}

function stored(): Record<string, string> {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
    return Object.fromEntries(
      Object.entries(saved).filter((entry): entry is [string, string] =>
        /^[A-Za-z0-9_-]{20,100}$/.test(String(entry[1])),
      ),
    );
  } catch {
    return {};
  }
}

function write(links: Record<string, string>) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(links));
    unsaved = {};
  } catch {
    unsaved = links;
  }
  tell();
}

function tell() {
  for (const listener of listeners) listener();
}

/** Every trip opened with a link on this device, with the link. */
export function guestLinks(): Record<string, string> {
  return read();
}

export function hasGuestLinks(): boolean {
  return Object.keys(read()).length > 0;
}

/** The view-only link this device opened a trip with, if any. */
export function guestLink(tripId: string): string | null {
  return read()[tripId] ?? null;
}

/** The trip a view-only link opened here before: it then opens without a connection too. */
export function guestTripOf(token: string): string | null {
  return Object.entries(read()).find(([, saved]) => saved === token)?.[0] ?? null;
}

export function rememberGuestLink(tripId: string, token: string) {
  write({ ...read(), [tripId]: token });
}

/** Told even when storage is empty already: clearing a device empties it before this runs. */
export function forgetAllGuestLinks() {
  unsaved = {};
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked: nothing was written there.
  }
  tell();
}

export function forgetGuestLink(tripId: string) {
  const links = read();
  if (!(tripId in links)) return;
  delete links[tripId];
  write(links);
}
