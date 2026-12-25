import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  // Thinned mint over grey would be dark green, so at night these are plain grey.
  return (
    <div
      className={cn("animate-pulse rounded-md bg-primary/10 dark:bg-muted", className)}
      {...props}
    />
  );
}

export { Skeleton };
