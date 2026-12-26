// The only place the offline service worker is registered. It never runs in development,
// inside an iframe, or when the URL has ?sw=off.
const SW_PATH = "/sw.js";

/** The address this visit started at. An invite link moves on to its trip straight away. */
const OPENED_AT = typeof window === "undefined" ? "/" : window.location.pathname;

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

/**
 * Keeps this screen for opening or reloading without a connection. Moving around inside the app
 * never loads a page, so the service worker alone wouldn't have a copy.
 */
export function keepScreenOffline(path: string) {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  void (async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return;
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    if (!(await cache.match(path))) await cache.add(path);
  })().catch(() => {
    // Offline or blocked: kept on a later visit instead.
  });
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
    // Keep a copy of the trip list, this screen and the address that was opened, so the app shell
    // opens without a connection, also from the message a link came in.
    // Trip data itself lives in localStorage (see trip-store.ts).
    const cache = await caches.open(`workbox-runtime-${registration.scope}`);
    const pages = Array.from(new Set(["/", OPENED_AT, window.location.pathname]));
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
