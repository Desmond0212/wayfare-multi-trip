import { useSyncExternalStore } from "react";
import { APP_SCROLL_ID } from "@/lib/app-scroll";

/** The phone's own status bar where it isn't at the top (src/screen-edges.css), in pixels. */
const EDGES = ["--bar-top", "--bar-right", "--bar-left"] as const;

/** Half a turn moves the bar to the other side without resizing the window, so watch the app too. */
function onChange(changed: () => void) {
  window.addEventListener("resize", changed);
  const app = document.getElementById(APP_SCROLL_ID);
  const watch = app && "ResizeObserver" in window ? new ResizeObserver(changed) : null;
  if (app) watch?.observe(app);
  return () => {
    window.removeEventListener("resize", changed);
    watch?.disconnect();
  };
}

function read(): string {
  const style = getComputedStyle(document.documentElement);
  return EDGES.map((edge) => parseFloat(style.getPropertyValue(edge)) || 0).join();
}

type BarSpace = { top: number; right: number; left: number };

function parse(edges: string): BarSpace {
  const [top = 0, right = 0, left = 0] = edges.split(",").map(Number);
  return { top, right, left };
}

/** The same at this moment, for a script that measures once. */
export const barSpace = (): BarSpace => parse(read());

/**
 * How far menus and pop-ups keep from each edge. They're placed by script, which can't see CSS
 * insets, so without this one near the side would open under an iPhone Duo's clock.
 */
export function useBarSpace(): BarSpace {
  return parse(useSyncExternalStore(onChange, read, () => ""));
}
