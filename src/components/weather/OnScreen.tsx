import { useEffect, useRef, type ReactNode } from "react";

let observer: IntersectionObserver | null = null;

function watch(element: Element) {
  observer ??= new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries)
      target.toggleAttribute("data-away", !isIntersecting);
  });
  observer.observe(element);
  return () => observer?.unobserve(element);
}

/**
 * Holds its motion still (src/weather-motion.css) while it's off the screen, so parts come in as
 * people scroll to them and a phone's battery isn't spent on what nobody sees.
 */
export function OnScreen({ children, className }: { children: ReactNode; className?: string }) {
  const part = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Without it, everything just keeps moving.
    if (!part.current || typeof IntersectionObserver === "undefined") return;
    return watch(part.current);
  }, []);
  return (
    <div ref={part} className={className}>
      {children}
    </div>
  );
}
