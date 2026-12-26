import { Link } from "@tanstack/react-router";
import { Bell, CircleUserRound, Luggage } from "lucide-react";

const TABS = [
  { to: "/", label: "Trips", icon: Luggage },
  { to: "/invites", label: "Invites", icon: Bell },
  { to: "/account", label: "Account", icon: CircleUserRound },
] as const;

/** Tabs outside a trip. Inside a trip the trip's own tabs take over (later step). */
export function AppNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-(--floor) z-50 border-t border-border bg-card/95 pl-(--bar-left) pr-(--bar-right) pb-safe backdrop-blur-md"
    >
      <ul className="mx-auto grid max-w-xl grid-cols-3">
        {TABS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              activeOptions={{ exact: to === "/", includeSearch: false }}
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
