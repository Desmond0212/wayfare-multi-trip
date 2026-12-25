/**
 * This device's copies of saved arrival cards: the list in localStorage and the QR screenshots
 * or PDFs in Cache Storage. They show passport details, so they go when the person signs out
 * and when they're no longer on the trip. Kept free of app imports so trip-store can use it.
 */
const LIST_PREFIX = "wayfare:arrival-cards:";
const FILES = "wayfare-arrival-cards";

export const cardFilePath = (cardId: string) => `/api/arrival-cards/${cardId}`;
/**
 * Goes up whenever copies are forgotten. A download that began before then (the person signed
 * out meanwhile) must not put its copy back.
 */
let forgotten = 0;
export const copiesMark = () => forgotten;

/** The trip is part of the key, so one trip's clean-up never touches another's files. */
const cacheKey = (tripId: string, cardId: string) => `${cardFilePath(cardId)}?trip=${tripId}`;

async function openFiles(): Promise<Cache | null> {
  try {
    return typeof caches === "undefined" ? null : await caches.open(FILES);
  } catch {
    return null;
  }
}

export function savedCardList<T>(tripId: string): T[] | undefined {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LIST_PREFIX + tripId) ?? "null");
    return Array.isArray(parsed) ? (parsed as T[]) : undefined;
  } catch {
    return undefined;
  }
}

export function rememberCardList(tripId: string, cards: unknown[], mark = forgotten) {
  if (mark !== forgotten) return;
  try {
    localStorage.setItem(LIST_PREFIX + tripId, JSON.stringify(cards));
  } catch {
    // Storage blocked or full: cards still work online.
  }
}

export async function savedCardFile(tripId: string, cardId: string): Promise<Blob | null> {
  const copy = await (await openFiles())?.match(cacheKey(tripId, cardId));
  return copy ? copy.blob() : null;
}

/** True when the file is now on this device; false when it only opens online. */
export async function rememberCardFile(
  tripId: string,
  cardId: string,
  blob: Blob,
  mark = forgotten,
): Promise<boolean> {
  try {
    const files = mark === forgotten ? await openFiles() : null;
    if (!files) return false;
    const copy = new Response(blob, { headers: { "content-type": blob.type } });
    await files.put(cacheKey(tripId, cardId), copy);
    if (mark === forgotten) return true;
    await caches.delete(FILES);
    return false;
  } catch {
    // No room or no Cache Storage.
    return false;
  }
}

/** Deletes this trip's files except the cards listed. */
export async function forgetOtherCardFiles(tripId: string, keepIds: string[]) {
  const files = await openFiles();
  if (!files) return;
  const wanted = new Set(keepIds.map((id) => cacheKey(tripId, id)));
  for (const request of await files.keys()) {
    const url = new URL(request.url);
    if (url.searchParams.get("trip") === tripId && !wanted.has(url.pathname + url.search))
      await files.delete(request);
  }
}

/** The person left the trip, was removed from it, or it was deleted. */
export function forgetTripCards(tripId: string) {
  forgotten++;
  try {
    localStorage.removeItem(LIST_PREFIX + tripId);
  } catch {
    // Storage blocked: there was nothing to forget.
  }
  void forgetOtherCardFiles(tripId, []).catch(() => {});
}

/**
 * Forgets cards of trips the person is no longer on. They may have been removed, or have left
 * on another phone, without ever opening the trip here again.
 */
export async function forgetCardsOutside(tripIds: string[]) {
  const mine = new Set(tripIds);
  const kept = new Set<string>();
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(LIST_PREFIX)) kept.add(key.slice(LIST_PREFIX.length));
    }
  } catch {
    // Storage blocked: no lists to look through.
  }
  // Opening the cache would create it, so look only when it's there.
  if (typeof caches !== "undefined" && (await caches.has(FILES)))
    for (const request of (await (await openFiles())?.keys()) ?? []) {
      const trip = new URL(request.url).searchParams.get("trip");
      if (trip) kept.add(trip);
    }
  for (const tripId of kept) if (!mine.has(tripId)) forgetTripCards(tripId);
}

/** Signing out. The list itself goes with every other `wayfare:` key. */
export function forgetAllCardFiles() {
  forgotten++;
  if (typeof caches !== "undefined") void caches.delete(FILES).catch(() => {});
}
