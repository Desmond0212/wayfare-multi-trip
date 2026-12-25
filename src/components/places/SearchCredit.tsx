import { ExternalLink } from "@/components/ExternalLink";
import type { GeoSource } from "@/lib/api-client";

/** Geoapify's free plan must be credited wherever its results are shown. */
export function SearchCredit({ source, className }: { source: GeoSource; className?: string }) {
  if (source !== "geoapify") return null;
  return (
    <p className={className ?? "text-xs text-muted-foreground"}>
      Search by{" "}
      <ExternalLink href="https://www.geoapify.com/" variant="plain" className="min-h-0 text-xs">
        Geoapify
      </ExternalLink>{" "}
      · © OpenStreetMap contributors
    </p>
  );
}
