/** Light or dark: a quick button for a screen's header, and the setting itself with its name. */
import { Moon, Sun, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { setTheme, useTheme, type Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { theme: Theme; label: string; icon: LucideIcon }[] = [
  { theme: "light", label: "Light", icon: Sun },
  { theme: "dark", label: "Dark", icon: Moon },
];

/** The middle of what was tapped, so the change spreads from there with a keyboard too. */
function middleOf(element: Element) {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

export function ThemeButton({ className }: { className?: string }) {
  const dark = useTheme() === "dark";
  const Icon = dark ? Sun : Moon;
  return (
    <button
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={(e) => setTheme(dark ? "light" : "dark", middleOf(e.currentTarget))}
      className={cn(
        "grid size-11 place-items-center rounded-full text-foreground hover:bg-secondary",
        className,
      )}
    >
      <Icon key={dark ? "sun" : "moon"} className="wx-pop size-5" aria-hidden />
    </button>
  );
}

export function ThemeSwitch({ className }: { className?: string }) {
  const theme = useTheme();
  const name = useId();
  return (
    <section
      role="radiogroup"
      aria-labelledby={`${name}-title`}
      className={cn("rounded-2xl border border-border bg-card p-4", className)}
    >
      <h2 id={`${name}-title`} className="text-sm font-semibold">
        Appearance
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Kept on this device only.</p>
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-secondary p-1">
        {OPTIONS.map(({ theme: value, label, icon: Icon }) => (
          <label
            key={value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors",
              "has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
              theme === value
                ? "bg-primary text-primary-foreground shadow-card"
                : "text-secondary-foreground",
            )}
          >
            <input
              type="radio"
              name={name}
              value={value}
              checked={theme === value}
              onChange={(e) => setTheme(value, middleOf(e.currentTarget.parentElement!))}
              className="sr-only"
            />
            <Icon className="size-4" aria-hidden /> {label}
          </label>
        ))}
      </div>
    </section>
  );
}
