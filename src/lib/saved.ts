/**
 * Small copies of what a service answered, kept on the device. When its storage is full or
 * blocked they stay in memory instead, so what's on screen survives until the page is closed.
 */
const memory = new Map<string, string>();

export function readSaved(key: string): string | null {
  if (typeof window === "undefined") return null;
  const kept = memory.get(key);
  if (kept !== undefined) return kept;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSaved(key: string, value: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
}
