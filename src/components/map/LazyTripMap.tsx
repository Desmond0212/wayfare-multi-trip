import { lazy, Suspense, type ComponentProps } from "react";
import { useHydrated } from "@tanstack/react-router";
import type TripMapType from "@/components/map/TripMap";
import type {
  PinPickerMap as PinPickerMapType,
  RouteMap as RouteMapType,
} from "@/components/map/TripMap";

// Leaflet touches `window` when imported, so it loads only in the browser, after hydration.
const TripMap = lazy(() => import("@/components/map/TripMap"));
const PinPickerMap = lazy(() =>
  import("@/components/map/TripMap").then((module) => ({ default: module.PinPickerMap })),
);
const RouteMap = lazy(() =>
  import("@/components/map/TripMap").then((module) => ({ default: module.RouteMap })),
);

function MapPlaceholder() {
  return (
    <div className="grid size-full place-items-center bg-muted text-sm text-muted-foreground">
      Loading map…
    </div>
  );
}

export function LazyTripMap(props: ComponentProps<typeof TripMapType>) {
  const hydrated = useHydrated();
  if (!hydrated) return <MapPlaceholder />;
  return (
    <Suspense fallback={<MapPlaceholder />}>
      <TripMap {...props} />
    </Suspense>
  );
}

export function LazyPinPickerMap(props: ComponentProps<typeof PinPickerMapType>) {
  const hydrated = useHydrated();
  if (!hydrated) return <MapPlaceholder />;
  return (
    <Suspense fallback={<MapPlaceholder />}>
      <PinPickerMap {...props} />
    </Suspense>
  );
}

export function LazyRouteMap(props: ComponentProps<typeof RouteMapType>) {
  const hydrated = useHydrated();
  if (!hydrated) return <MapPlaceholder />;
  return (
    <Suspense fallback={<MapPlaceholder />}>
      <RouteMap {...props} />
    </Suspense>
  );
}
