import { useSyncExternalStore } from "react";

/** The phone's own status bar where it isn't at the top (src/screen-edges.css), in pixels. */
const EDGES = ["--bar-top", "--bar-right", "--bar-left"] as const;

function onResize(changed: () => void) {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
}

function read(): string {
  const style = getComputedStyle(document.documentElement);
  return EDGES.map((edge) => parseFloat(style.getPropertyValue(edge)) || 0).join();
}

/**
 * How far menus and pop-ups keep from each edge. They're placed by script, which can't see CSS
 * insets, so without this one near the side would open under an iPhone Duo's clock.
 */
export function useBarSpace(): { top: number; right: number; left: number } {
  const [top = 0, right = 0, left = 0] = useSyncExternalStore(onResize, read, () => "")
    .split(",")
    .map(Number);
  return { top, right, left };
}
