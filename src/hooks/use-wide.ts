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
 * tablets and laptops. Folded phones get the single-column phone layout.
 */
export const useIsWide = mediaHook("(min-width: 640px)");

/** Laptops and large tablets in landscape: navigation moves to a side rail. */
export const useIsDesktop = mediaHook("(min-width: 1024px)");

/** A foldable reporting its hinge as two side-by-side screen segments. */
export const useIsSplitScreen = mediaHook("(horizontal-viewport-segments: 2)");
