/**
 * What someone did with a trip's "What to bring" on this device: the things they took over to a
 * list (so that deleting one there is a "no", and it isn't suggested again), and whether they
 * closed the card. Signing out clears it, like every key that starts with "wayfare:".
 */
export interface BringMemory {
  taken: string[];
  open: boolean | null;
}
const keyFor = (tripId: string) => `wayfare:bring:${tripId}`;

export function readBring(tripId: string): BringMemory {
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(tripId)) ?? "{}") as Partial<BringMemory>;
    return {
      taken: Array.isArray(saved.taken) ? saved.taken.filter((t) => typeof t === "string") : [],
      open: typeof saved.open === "boolean" ? saved.open : null,
    };
  } catch {
    return { taken: [], open: null };
  }
}

export function saveBring(tripId: string, memory: BringMemory) {
  try {
    localStorage.setItem(keyFor(tripId), JSON.stringify(memory));
  } catch {
    // Storage full or blocked: it's remembered until the screen is closed.
  }
}
