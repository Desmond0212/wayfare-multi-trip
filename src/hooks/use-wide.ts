import { useSyncExternalStore } from "react";

function mediaHook(query: string) {
  const subscribe = (onChange: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener?.("change", onChange);
    return () => list.removeEventListener?.("change", onChange);
  };
  return () =>
    useSyncExternalStore(
      subscribe,
      () => window.matchMedia(query).matches,
      () => false,
    );
}

/**
 * Two-pane layouts from 640 px: unfolded foldables (iPhone and Android book-style folds),
 * tablets and laptops. Folded phones get the single-column phone layout, and so does a closed
 * iPhone Duo on its side: the same query as the `sm:` classes (src/styles.css says why).
 */
export const useIsWide = mediaHook(
  "(min-width: 640px) and (max-height: 439.9px), (min-width: 640px) and (min-height: 500.1px), (min-width: 700.1px)",
);

/** A phone held sideways: room beside each other, hardly any height. The same as the `low:` classes. */
export const useIsLow = mediaHook("(min-width: 560px) and (max-height: 500px)");

/** Two months beside each other, also with the browser's text set larger: `rem` grows with it. */
export const useTwoMonthsFit = mediaHook("(min-width: 40rem)");

/** Laptops and large tablets in landscape: navigation moves to a side rail. */
export const useIsDesktop = mediaHook("(min-width: 1024px)");

/** A foldable reporting its hinge as two side-by-side screen segments. */
export const useIsSplitScreen = mediaHook("(horizontal-viewport-segments: 2)");
