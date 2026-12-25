import { useEffect, useSyncExternalStore } from "react";
import type { Coordinates } from "@/lib/model";
import { distanceKm } from "@/lib/places";

/** The phone's position, shared by every page. Held in memory only, never saved. */

export type DeviceStatus = "idle" | "pending" | "ok" | "denied" | "unavailable";

export interface DeviceLocationState {
  /** Latest position (moves live while the Map is watching). */
  coords: Coordinates | null;
  /** GPS accuracy of `coords`, in metres. */
  accuracy: number | null;
  /**
   * Where street routes are measured from. Moves only after the phone has travelled more than
   * ANCHOR_STEP_KM, so walking around does not re-ask the free routing service every few metres.
   */
  anchor: Coordinates | null;
  status: DeviceStatus;
}

export const ANCHOR_STEP_KM = 0.1;

const SERVER_STATE: DeviceLocationState = {
  coords: null,
  accuracy: null,
  anchor: null,
  status: "idle",
};
let current: DeviceLocationState = SERVER_STATE;
const listeners = new Set<() => void>();

function set(next: DeviceLocationState) {
  current = next;
  listeners.forEach((listener) => listener());
}

function onPosition(position: GeolocationPosition | { coords: GeolocationCoordinates }) {
  const coords = { lat: position.coords.latitude, lng: position.coords.longitude };
  const anchor =
    current.anchor && distanceKm(current.anchor, coords) <= ANCHOR_STEP_KM
      ? current.anchor
      : coords;
  set({
    coords,
    accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : null,
    anchor,
    status: "ok",
  });
}

function onError(error: GeolocationPositionError) {
  set({
    ...current,
    status: error.code === error.PERMISSION_DENIED ? "denied" : "unavailable",
  });
}

const OPTIONS: PositionOptions = { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 };

function supported(): boolean {
  return typeof navigator !== "undefined" && Boolean(navigator.geolocation);
}

/** Ask for the phone's position once. `fresh` refuses an older cached fix (for pinning a place). */
export function requestDeviceLocation({
  fresh = false,
}: { fresh?: boolean } = {}): Promise<Coordinates | null> {
  if (!supported()) {
    set({ ...current, status: "unavailable" });
    return Promise.resolve(null);
  }
  if (current.status !== "ok") set({ ...current, status: "pending" });
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        onPosition(position);
        resolve(current.coords);
      },
      (error) => {
        onError(error);
        resolve(null);
      },
      fresh ? { ...OPTIONS, maximumAge: 0 } : OPTIONS,
    );
  });
}

// One shared watch, however many screens ask for live updates.
let watchId: number | null = null;
let watchers = 0;

/** Follow the phone's position until the returned function is called. */
export function startWatchingLocation(): () => void {
  if (!supported()) {
    set({ ...current, status: "unavailable" });
    return () => {};
  }
  watchers += 1;
  if (watchId === null) {
    if (current.status !== "ok") set({ ...current, status: "pending" });
    watchId = navigator.geolocation.watchPosition(onPosition, onError, {
      ...OPTIONS,
      maximumAge: 5_000,
    });
  }
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    watchers -= 1;
    if (watchers === 0 && watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      watchId = null;
    }
  };
}

/** Whether the site may already use location without asking (so tracking can start by itself). */
export async function locationAlreadyAllowed(): Promise<boolean> {
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" });
    return status?.state === "granted";
  } catch {
    return false;
  }
}

/**
 * Follow the phone while `active` and the page is visible. Starts on its own only when location
 * is already allowed or a position was already shared in this visit; otherwise it waits for a tap.
 */
export function useLiveDeviceLocation(active: boolean) {
  // Re-check once a position arrives (e.g. after the traveller taps the locate button).
  const shared = useDeviceLocation().status === "ok";
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    const begin = () => {
      if (!stop && document.visibilityState === "visible") stop = startWatchingLocation();
    };
    const end = () => {
      stop?.();
      stop = null;
    };
    const onVisibility = () => (document.visibilityState === "visible" ? begin() : end());
    void (async () => {
      const allowed = current.status === "ok" || (await locationAlreadyAllowed());
      if (cancelled || !allowed) return;
      begin();
      document.addEventListener("visibilitychange", onVisibility);
    })();
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      end();
    };
  }, [active, shared]);
}

export function getDeviceLocation(): DeviceLocationState {
  return current;
}

export function __resetDeviceLocationForTests() {
  if (watchId !== null && supported()) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  watchers = 0;
  current = SERVER_STATE;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDeviceLocation(): DeviceLocationState {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => SERVER_STATE,
  );
}
