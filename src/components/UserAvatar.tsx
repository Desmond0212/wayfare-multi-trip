import { initials } from "@/lib/initials";
import { cn } from "@/lib/utils";

export function UserAvatar({
  name,
  url,
  className,
}: {
  name: string;
  url?: string | null;
  className?: string;
}) {
  if (url) {
    return (
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        className={cn("size-9 rounded-full border-2 border-card object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 place-items-center rounded-full border-2 border-card bg-primary text-xs font-bold text-primary-foreground",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
