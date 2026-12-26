import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import {
  HeadContent,
  Link,
  Outlet,
  ScriptOnce,
  Scripts,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { AppNav } from "@/components/AppNav";
import { Toaster } from "@/components/ui/sonner";
import { APP_SCROLL_ID } from "@/lib/app-scroll";
import { registerOfflineSupport } from "@/lib/pwa-register";
import { THEME_SCRIPT, followTheme } from "@/lib/theme";

const DESCRIPTION = "Plan trips to any country, on your own or together with friends.";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[70svh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-3xl font-semibold">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This page doesn&apos;t exist or has moved.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          Go to your trips
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  return (
    // It stands in for the whole app, so nothing else keeps it off the side status bar.
    <div className="flex min-h-[70svh] items-center justify-center pl-[calc(1rem+var(--bar-left))] pr-[calc(1rem+var(--bar-right))]">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">This page didn&apos;t load</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. Try again, or go back to your trips.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              void router.invalidate();
              reset();
            }}
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            Try again
          </button>
          <a
            href="/"
            className="rounded-full border border-input px-5 py-2.5 text-sm font-semibold"
          >
            Your trips
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Wayfare" },
      { name: "description", content: DESCRIPTION },
      { name: "theme-color", content: "#1f3d32" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "Wayfare" },
      { property: "og:title", content: "Wayfare" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700&family=Fraunces:opsz,wght@9..144,500;9..144,600&display=swap",
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    // The dark class is put on before React starts, so React mustn't expect it to be missing.
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <ScriptOnce>{THEME_SCRIPT}</ScriptOnce>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => void registerOfflineSupport(), []);
  useEffect(followTheme, []);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Trips, Invites and Account share the app tabs; a trip has its own tabs (see trips.$tripId).
  const showNav = pathname === "/" || pathname === "/invites" || pathname === "/account";
  // Trip screens and the new-trip wizard lay out their own columns from sm up.
  const wizard = pathname === "/trips/new";
  const wide = pathname.startsWith("/trips/") && !wizard;

  return (
    <QueryClientProvider client={queryClient}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-[calc(0.75rem+var(--bar-left))] focus:top-[calc(0.75rem+var(--bar-top))] focus:z-[60] focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div
        id={APP_SCROLL_ID}
        data-scroll-restoration-id={APP_SCROLL_ID}
        className="fixed inset-x-0 bottom-(--floor) top-(--bar-top) overflow-y-auto overscroll-y-contain pl-(--bar-left) pr-(--bar-right)"
      >
        <div
          className={`mx-auto min-h-full bg-background ${
            wide
              ? // Beside a foldable's status bar a little wider, so the map fills what's left.
                "max-w-[calc(36rem+var(--bar-left)+var(--bar-right))] pb-nav sm:max-w-none lg:pb-6"
              : wizard
                ? "max-w-xl sm:max-w-none"
                : `max-w-xl sm:max-w-2xl ${showNav ? "pb-nav" : ""}`
          }`}
        >
          <main id="main">
            <Outlet />
          </main>
        </div>
      </div>
      {showNav && <AppNav />}
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
