import { useEffect, useRef, type ReactNode } from "react";

/**
 * Holds its motion still (src/weather-motion.css) while it's off the screen, so parts come in as
 * people scroll to them and a phone's battery isn't spent on what nobody sees.
 */
export function OnScreen({ children, className }: { children: ReactNode; className?: string }) {
  const part = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = part.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      element.toggleAttribute("data-away", !entries.at(-1)?.isIntersecting);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={part} className={className}>
      {children}
    </div>
  );
}
