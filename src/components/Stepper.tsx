import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** A − value + counter for small whole numbers (travellers, days). The value can also be typed. */
export function Stepper({
  id,
  value,
  onChange,
  min = 1,
  max = 50,
  unit,
  disabled = false,
  className,
}: {
  id: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  /** Shown after the number, e.g. "people". Pass [singular, plural]. */
  unit?: [string, string];
  disabled?: boolean;
  className?: string;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const clamp = (n: number) => Math.max(min, Math.min(max, Math.round(n)));

  const button =
    "grid size-11 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-secondary disabled:opacity-40";

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <button
        type="button"
        aria-label="Fewer"
        aria-controls={id}
        disabled={disabled || value <= min}
        onClick={() => onChange(clamp(value - 1))}
        className={button}
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <div className="flex min-w-0 items-baseline gap-1.5">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={text}
          disabled={disabled}
          aria-valuemin={min}
          aria-valuemax={max}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 3);
            setText(digits);
            if (digits) onChange(clamp(Number(digits)));
          }}
          onBlur={() => setText(String(value))}
          className="w-12 rounded-lg bg-transparent text-center font-display text-2xl font-semibold tabular-nums focus-visible:outline-2"
        />
        {unit && (
          <span className="text-sm text-muted-foreground">{value === 1 ? unit[0] : unit[1]}</span>
        )}
      </div>
      <button
        type="button"
        aria-label="More"
        aria-controls={id}
        disabled={disabled || value >= max}
        onClick={() => onChange(clamp(value + 1))}
        className={button}
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}
