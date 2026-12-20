import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Personal ★: saved for this traveller only, also on view-only trips. */
export function StarButton({
  starred,
  onToggle,
  name,
  className,
}: {
  starred: boolean;
  onToggle: () => void;
  name: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={starred}
      aria-label={starred ? `Remove ${name} from my stars` : `Star ${name}`}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={cn("grid size-11 shrink-0 place-items-center rounded-full", className)}
    >
      <Star
        className={cn("size-5", starred ? "fill-clay text-clay" : "text-muted-foreground")}
        aria-hidden
      />
    </button>
  );
}
