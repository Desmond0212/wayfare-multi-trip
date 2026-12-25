import type { ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

const styles = {
  solid: "bg-primary text-primary-foreground hover:bg-primary/90",
  outline: "border border-input bg-card text-foreground hover:bg-accent",
  plain: "text-primary underline underline-offset-4",
  /** Only a picture, so it needs a `label`. */
  icon: "size-11 shrink-0 text-primary hover:bg-muted",
};

/** Every outside link opens in a new tab without handing over the opener. */
export function ExternalLink({
  href,
  children,
  variant = "outline",
  className,
  label,
}: {
  href: string;
  children: ReactNode;
  variant?: keyof typeof styles;
  className?: string;
  /** What a screen reader says instead of the children. */
  label?: string;
}) {
  if (variant === "icon")
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`${label} (opens in a new tab)`}
        className={cn("grid place-items-center rounded-full", styles.icon, className)}
      >
        {children}
      </a>
    );
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        variant === "plain"
          ? "inline-flex min-h-11 items-center gap-1 text-sm font-medium"
          : "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-medium transition-colors",
        styles[variant],
        className,
      )}
    >
      <span>{children}</span>
      <ArrowUpRight className="size-4 shrink-0" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}
