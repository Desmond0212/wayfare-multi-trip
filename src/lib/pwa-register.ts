// The only place the offline service worker is registered. It never runs in development,
// inside an iframe, or when the URL has ?sw=off.
const SW_PATH = "/sw.js";

function inIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

async function unregisterAppWorkers() {
  const registrations = await navigator.serviceWorker.getRegistrations();
  await Promise.all(
    registrations
      .filter((r) => {
        const url = r.active?.scriptURL ?? r.waiting?.scriptURL ?? r.installing?.scriptURL;
        return url ? new URL(url).pathname === SW_PATH : false;
      })
      .map((r) => r.unregister()),
  );
}

export async function registerOfflineSupport() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
  const refused =
    !import.meta.env.PROD ||
    inIframe() ||
    new URLSearchParams(window.location.search).get("sw") === "off";

  try {
    if (refused) {
      await unregisterAppWorkers();
      return;
    }
    const registration = await navigator.serviceWorker.register(SW_PATH);
    await navigator.serviceWorker.ready;
    // Keep a copy of the trip list and this screen so the app shell opens without a connection.
    // Trip data itself lives in localStorage (see trip-store.ts).
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    const pages = Array.from(new Set(["/", window.location.pathname]));
    await Promise.all(
      pages.map(async (path) => {
        try {
          if (!(await cache.match(path))) await cache.add(path);
        } catch {
          // Offline or blocked: cached on a later visit instead.
        }
      }),
    );
  } catch {
    // Offline support is a bonus; the app works online without it.
  }
}
