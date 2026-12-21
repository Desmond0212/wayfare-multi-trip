import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { APP_SCROLL_ID } from "./lib/app-scroll";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Pages scroll inside the app's own area (see lib/app-scroll), so reset that on navigation.
    scrollToTopSelectors: ["window", `#${APP_SCROLL_ID}`],
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
