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

const forgetters = new Set<() => void>();
/** For a module that keeps its own copy in memory: called when somebody signs out. */
export const onForget = (forget: () => void) => void forgetters.add(forget);

let signOuts = 0;
/** Goes up at every sign-out: whoever was asking something for the last person can stop. */
export const signOutCount = () => signOuts;

/** Signing out empties the device's storage; without this the copies in memory would come back. */
export function forgetSaved() {
  signOuts += 1;
  memory.clear();
  for (const forget of forgetters) forget();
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
