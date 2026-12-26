import { Link } from "@tanstack/react-router";
import { ArrowLeft, Ellipsis, House, ListChecks, Map, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { to: "/trips/$tripId", label: "Home", icon: House, exact: true },
  { to: "/trips/$tripId/map", label: "Map", icon: Map, exact: false },
  { to: "/trips/$tripId/places", label: "Places", icon: MapPin, exact: false },
  { to: "/trips/$tripId/plan", label: "Plan", icon: ListChecks, exact: false },
  { to: "/trips/$tripId/more", label: "More", icon: Ellipsis, exact: false },
] as const;

/** Bottom tabs on phones and unfolded foldables; a side rail from 1024 px. */
export function TripNav({ tripId, signedIn = true }: { tripId: string; signedIn?: boolean }) {
  return (
    <nav
      aria-label="Trip"
      className={cn(
        "fixed inset-x-0 bottom-(--floor) z-50 border-t border-border bg-card/95 pl-(--bar-left) pr-(--bar-right) pb-safe backdrop-blur-md",
        "lg:inset-x-auto lg:bottom-0 lg:left-0 lg:top-0 lg:w-24 lg:border-r lg:border-t-0 lg:pb-0 lg:pt-safe",
      )}
    >
      <ul className="mx-auto grid max-w-3xl grid-cols-5 lg:flex lg:h-full lg:flex-col lg:items-stretch lg:gap-1 lg:pt-4">
        {/* Without an account there is no list of trips to go back to. */}
        {signedIn && (
          <li className="hidden lg:block">
            <Link
              to="/"
              className="mb-3 flex min-h-14 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium text-muted-foreground"
            >
              <ArrowLeft className="size-5" aria-hidden />
              Trips
            </Link>
          </li>
        )}
        {TABS.map(({ to, label, icon: Icon, exact }) => (
          <li key={to}>
            <Link
              to={to}
              params={{ tripId }}
              activeOptions={{ exact, includeSearch: false }}
              className="group flex min-h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-medium text-muted-foreground transition-colors"
              activeProps={{ className: "text-primary", "aria-current": "page" }}
            >
              <span className="grid h-8 w-14 place-items-center rounded-full transition-colors group-aria-[current=page]:bg-accent">
                <Icon className="size-5" aria-hidden />
              </span>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
