/**
 * Light or dark, chosen on this device. Light unless someone picks dark: the phone's own setting
 * isn't followed. The `dark` class on <html> switches the colours in src/styles.css.
 */
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";

/** Stays after signing out: it says nothing about anyone, and the sign-in screen uses it too. */
export const THEME_KEY = "wayfare:theme";

/** Runs before the page is drawn, or a dark screen would flash white first. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.classList.add("dark")}catch{}`;

/** The browser's own bars, in the colours of src/styles.css. */
const BAR: Record<Theme, string> = { light: "#1f3d32", dark: "#0f1a15" };

const listeners = new Set<() => void>();
/** What was tapped, until the screen has caught up with it. */
let pending: Theme | null = null;
let latest: ViewTransition | null = null;

/** The choice on this device; null when its storage is blocked. */
function saved(): Theme | null {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return null;
  }
}

const current = (): Theme =>
  document.documentElement.classList.contains("dark") ? "dark" : "light";

function show(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[theme]);
  for (const listener of listeners) listener();
}

/** Keeps the browser's bars and other open tabs in step. Returns the clean-up. */
export function followTheme(): () => void {
  // Not the class alone: React takes it off when it has to draw the whole page again.
  show(saved() ?? current());
  const changed = (event: StorageEvent) => {
    if (event.key === THEME_KEY || event.key === null)
      show(event.newValue === "dark" ? "dark" : "light");
  };
  window.addEventListener("storage", changed);
  return () => window.removeEventListener("storage", changed);
}

/** Switches the colours. With motion on, the new ones spread from `from`, where it was tapped. */
export function setTheme(theme: Theme, from?: { x: number; y: number }) {
  if (theme === (pending ?? current())) return;
  try {
    if (theme === "dark") localStorage.setItem(THEME_KEY, theme);
    else localStorage.removeItem(THEME_KEY);
  } catch {
    // Storage blocked: the choice lasts until the page is closed.
  }
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!from || still || typeof document.startViewTransition !== "function") {
    show(theme);
    return;
  }
  const root = document.documentElement;
  root.dataset["themeSwitch"] = "";
  pending = theme;
  const change = document.startViewTransition(() => {
    if (pending === theme) pending = null;
    show(theme);
  });
  latest = change;
  // The page can't be tapped while the colours spread, so a touch ends it.
  const skip = () => change.skipTransition();
  window.addEventListener("pointerdown", skip, { capture: true });
  const far = Math.hypot(
    Math.max(from.x, window.innerWidth - from.x),
    Math.max(from.y, window.innerHeight - from.y),
  );
  const at = `at ${from.x}px ${from.y}px`;
  change.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0 ${at})`, `circle(${far}px ${at})`] },
        { duration: 450, easing: "ease-in-out", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    // Skipped, for example by a second tap: the colours have changed all the same.
    .catch(() => {});
  void change.finished.finally(() => {
    window.removeEventListener("pointerdown", skip, { capture: true });
    if (latest === change) delete root.dataset["themeSwitch"];
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current, () => "light");
}
