import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CATEGORY_STYLE } from "@/components/places/category-style";
import { clusterPoints, isActivationKey, pinLabel } from "@/lib/cluster";
import type { MapPoint } from "@/components/map/map-points";
import type { Coordinates } from "@/lib/model";
import { distanceKm, formatKm } from "@/lib/places";
import { isRide, type TransitRoute } from "@/lib/transit";

const CLUSTER_RADIUS_PX = 44;
const LABEL_ZOOM = 16;
const LIST_ZOOM = 17;
// OpenStreetMap's standard tiles: free, no key, attribution required, no bulk downloading.
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

function addBaseTiles(map: L.Map, onTileError?: () => void) {
  L.tileLayer(TILE_URL, {
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
  })
    .on("tileerror", () => onTileError?.())
    .addTo(map);
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function clusterList(items: MapPoint[], onPick: (placeId: string) => void): HTMLElement {
  const list = document.createElement("ul");
  list.className = "trip-popup-list";
  for (const item of items) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.name;
    button.addEventListener("click", () => onPick(item.placeId));
    li.appendChild(button);
    list.appendChild(li);
  }
  return list;
}

export default function TripMap({
  points,
  selectedPlaceId,
  onSelect,
  starred,
  fallbackCentre,
  label,
  me = null,
  centerRequest = 0,
  onTileError,
}: {
  points: MapPoint[];
  selectedPlaceId: string | null;
  onSelect: (placeId: string) => void;
  starred: string[];
  /** Where to look when there are no pins (the destination's centre). */
  fallbackCentre: Coordinates | null;
  label: string;
  me?: { coords: Coordinates; accuracy: number | null } | null;
  /** Increase to centre on `me` (now, or when the first position arrives). */
  centerRequest?: number;
  onTileError?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const meLayerRef = useRef<L.LayerGroup | null>(null);
  const pendingCenterRef = useRef(false);
  const fitKeyRef = useRef("");
  const userMovedRef = useRef(false);
  const refitRef = useRef<() => void>(() => {});
  const onSelectRef = useRef(onSelect);
  const onTileErrorRef = useRef(onTileError);
  const starredRef = useRef(new Set(starred));
  onSelectRef.current = onSelect;
  onTileErrorRef.current = onTileError;
  starredRef.current = new Set(starred);
  const labelFrom = me?.coords ?? null;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const start = fallbackCentre ?? { lat: 20, lng: 105 };
    const map = L.map(container, {
      center: [start.lat, start.lng],
      zoom: fallbackCentre ? 13 : 3,
      zoomControl: true,
    });
    addBaseTiles(map, () => onTileErrorRef.current?.());
    layerRef.current = L.layerGroup().addTo(map);
    meLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // The map is often created before its box has its final size (lazy load, sheets, folding
    // or unfolding the phone). Re-measure whenever the box changes, and keep the pins in view
    // until the traveller moves the map themselves.
    const markMoved = () => {
      userMovedRef.current = true;
    };
    map.on("dragstart", markMoved);
    container.addEventListener("wheel", markMoved, { passive: true });
    container.addEventListener("touchstart", markMoved, { passive: true });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            map.invalidateSize();
            if (!userMovedRef.current) refitRef.current();
          });
    observer?.observe(container);
    return () => {
      observer?.disconnect();
      container.removeEventListener("wheel", markMoved);
      container.removeEventListener("touchstart", markMoved);
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      meLayerRef.current = null;
    };
    // The map is created once; later centres come through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pinMarker(point: MapPoint, isSelected: boolean, withLabel: boolean) {
    const c = point.coords;
    const km = labelFrom ? distanceKm(labelFrom, c) : null;
    const star = starredRef.current.has(point.placeId);
    const text = withLabel
      ? `<span class="trip-pin-label" aria-hidden="true">${star ? '<span class="trip-pin-pref">★</span>' : ""}<span class="trip-pin-name">${escapeHtml(point.name)}</span>${
          km === null ? "" : `<span class="trip-pin-km">${escapeHtml(formatKm(km))}</span>`
        }</span>`
      : "";
    const full = pinLabel(point.name, km, star);
    const colour = isSelected ? "" : ` style="background:${CATEGORY_STYLE[point.category].pin}"`;
    return L.marker([c.lat, c.lng], {
      title: full,
      alt: full,
      keyboard: true,
      zIndexOffset: isSelected ? 1000 : 0,
      icon: L.divIcon({
        className: "",
        html: `<span class="trip-pin-wrap"><span class="trip-pin" data-selected="${isSelected}"${colour}></span>${
          star ? '<span class="trip-pin-star" aria-hidden="true">★</span>' : ""
        }${text}</span>`,
        iconSize: [36, 36],
        iconAnchor: [18, 36],
      }),
    })
      .on("click", () => onSelectRef.current(point.placeId))
      .on("keypress", (event: L.LeafletKeyboardEvent) => {
        if (isActivationKey(event.originalEvent.key)) onSelectRef.current(point.placeId);
      });
  }

  const drawRef = useRef<() => void>(() => {});
  drawRef.current = () => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    const active = document.activeElement;
    const pinHadFocus =
      active instanceof HTMLElement &&
      active.classList.contains("leaflet-marker-icon") &&
      containerRef.current?.contains(active) === true;
    layer.clearLayers();
    const showLabels = map.getZoom() >= LABEL_ZOOM;
    const selected = points.filter((p) => p.placeId === selectedPlaceId);
    const others = points.filter((p) => p.placeId !== selectedPlaceId);
    const clusters = clusterPoints(
      others.map((p) => {
        const xy = map.latLngToLayerPoint([p.coords.lat, p.coords.lng]);
        return { id: p.id, x: xy.x, y: xy.y, item: p };
      }),
      CLUSTER_RADIUS_PX,
    );
    for (const cluster of clusters) {
      const [only] = cluster.items;
      if (cluster.items.length === 1 && only) {
        pinMarker(only, false, showLabels).addTo(layer);
        continue;
      }
      const centre = map.layerPointToLatLng([cluster.x, cluster.y]);
      const items = cluster.items;
      const open = () => {
        if (map.getZoom() >= LIST_ZOOM) {
          L.popup({ className: "trip-popup", closeButton: true })
            .setLatLng(centre)
            .setContent(
              clusterList(items, (placeId) => {
                map.closePopup();
                onSelectRef.current(placeId);
              }),
            )
            .openOn(map);
          map.getContainer().querySelector<HTMLButtonElement>(".trip-popup-list button")?.focus();
          return;
        }
        map.fitBounds(L.latLngBounds(items.map((i) => [i.coords.lat, i.coords.lng])), {
          padding: [60, 60],
          maxZoom: 18,
        });
      };
      L.marker(centre, {
        title: `${items.length} places`,
        alt: `${items.length} places`,
        keyboard: true,
        icon: L.divIcon({
          className: "",
          html: `<span class="trip-cluster">${items.length}</span>`,
          iconSize: [40, 40],
          iconAnchor: [20, 20],
        }),
      })
        .on("click", open)
        .on("keypress", (event: L.LeafletKeyboardEvent) => {
          if (isActivationKey(event.originalEvent.key)) open();
        })
        .addTo(layer);
    }
    selected.forEach((p, index) => {
      const marker = pinMarker(p, true, true).addTo(layer);
      if (pinHadFocus && index === 0) marker.getElement()?.focus();
    });
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const redraw = () => drawRef.current();
    map.on("zoomend", redraw);
    return () => {
      map.off("zoomend", redraw);
    };
  }, []);

  // Fit the view when the set of pins changes; redraw on any change.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const fit = () => {
      const latLngs = points.map((p) => [p.coords.lat, p.coords.lng] as L.LatLngTuple);
      const first = latLngs[0];
      if (latLngs.length === 1 && first) map.setView(first, 16);
      else if (latLngs.length > 1)
        map.fitBounds(L.latLngBounds(latLngs), { padding: [40, 40], maxZoom: 17 });
      else if (fallbackCentre) map.setView([fallbackCentre.lat, fallbackCentre.lng], 13);
    };
    refitRef.current = () => {
      fit();
      drawRef.current();
    };
    const key = points.map((p) => p.id).join("|");
    if (key !== fitKeyRef.current) {
      fitKeyRef.current = key;
      // A new set of pins (filter or city changed) is a fresh view.
      userMovedRef.current = false;
      fit();
    }
    drawRef.current();
  }, [points, selectedPlaceId, fallbackCentre]);

  const starredKey = starred.join("|");
  const labelKey = labelFrom ? `${labelFrom.lat},${labelFrom.lng}` : "";
  useEffect(() => {
    drawRef.current();
  }, [starredKey, labelKey]);

  // The blue "you are here" dot and its accuracy circle.
  useEffect(() => {
    const layer = meLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    if (!me) return;
    const point: L.LatLngTuple = [me.coords.lat, me.coords.lng];
    if (me.accuracy && me.accuracy > 0) {
      L.circle(point, {
        radius: me.accuracy,
        className: "trip-me-accuracy",
        interactive: false,
      }).addTo(layer);
    }
    L.marker(point, {
      interactive: false,
      keyboard: false,
      zIndexOffset: 2000,
      icon: L.divIcon({
        className: "",
        html: '<span class="trip-me" role="img" aria-label="You are here"></span>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      }),
    }).addTo(layer);
  }, [me]);

  useEffect(() => {
    if (centerRequest > 0) pendingCenterRef.current = true;
  }, [centerRequest]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !me || !pendingCenterRef.current) return;
    pendingCenterRef.current = false;
    map.setView([me.coords.lat, me.coords.lng], Math.max(map.getZoom(), 16));
  }, [me, centerRequest]);

  // Keep the selected place in view.
  useEffect(() => {
    const map = mapRef.current;
    const first = points.find((p) => p.placeId === selectedPlaceId);
    if (!map || !first) return;
    const point: L.LatLngTuple = [first.coords.lat, first.coords.lng];
    if (!map.getBounds().pad(-0.1).contains(point)) map.panTo(point);
  }, [selectedPlaceId, points]);

  // Folding or unfolding the phone resizes the container.
  useEffect(() => {
    const container = containerRef.current;
    const map = mapRef.current;
    if (!container || !map || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={label}
      className="isolate z-0 size-full"
    />
  );
}

/** About 10 cm: more digits only look precise. */
function rounded(point: { lat: number; lng: number }): Coordinates {
  return { lat: Number(point.lat.toFixed(6)), lng: Number(point.lng.toFixed(6)) };
}

/**
 * A map for setting where a place is, when the free map doesn't know it: tap to drop the pin,
 * drag it to adjust, or move the map and pin its middle (also reachable by keyboard).
 */
export function PinPickerMap({
  pin,
  start,
  focus,
  onPick,
  onTileError,
  label,
}: {
  pin: Coordinates | null;
  /** Where to look first when there is no pin yet (usually the city's centre). */
  start: Coordinates | null;
  /** Move the view here: a searched street or the phone's position. A new object moves again. */
  focus: { coords: Coordinates; zoom: number } | null;
  onPick: (coords: Coordinates) => void;
  onTileError?: () => void;
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onPickRef = useRef(onPick);
  const onTileErrorRef = useRef(onTileError);
  onPickRef.current = onPick;
  onTileErrorRef.current = onTileError;
  /** Leaflet doesn't wrap longitudes on its own (a tap past 180° on a Fiji trip, say). */
  const pick = (point: L.LatLng) => {
    const map = mapRef.current;
    onPickRef.current(rounded(map ? map.wrapLatLng(point) : point));
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const first = pin ?? start;
    const map = L.map(container, {
      center: first ? [first.lat, first.lng] : [20, 105],
      zoom: pin ? 17 : first ? 14 : 3,
      zoomControl: true,
      // A tap sets the pin, so double-tap must not zoom (its first tap would move the pin), and
      // the mouse wheel must not zoom while the form scrolls past. Pinch and +/- still zoom.
      doubleClickZoom: false,
      scrollWheelZoom: false,
    });
    addBaseTiles(map, () => onTileErrorRef.current?.());
    map.on("click", (event: L.LeafletMouseEvent) => pick(event.latlng));
    mapRef.current = map;
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => map.invalidateSize());
    observer?.observe(container);
    return () => {
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // The map is created once; the pin and later views come through the effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lat = pin?.lat ?? null;
  const lng = pin?.lng ?? null;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (lat === null || lng === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }
    if (markerRef.current) markerRef.current.setLatLng([lat, lng]);
    else {
      markerRef.current = L.marker([lat, lng], {
        draggable: true,
        keyboard: false,
        title: "The place's pin. Drag to adjust.",
        alt: "The place's pin",
        icon: L.divIcon({
          className: "",
          html: '<span class="trip-pin-wrap"><span class="trip-pin" data-selected="true"></span></span>',
          iconSize: [36, 36],
          iconAnchor: [18, 36],
        }),
      })
        // Tapping the pin itself must not reach the map (which would move the pin to the finger).
        .on("click", L.DomEvent.stopPropagation)
        .on("dragend", (event) => pick((event.target as L.Marker).getLatLng()))
        .addTo(map);
    }
    if (!map.getBounds().pad(-0.1).contains([lat, lng])) map.panTo([lat, lng]);
  }, [lat, lng]);

  useEffect(() => {
    if (focus) mapRef.current?.setView([focus.coords.lat, focus.coords.lng], focus.zoom);
  }, [focus]);

  // Choosing another city in the form moves the map there, while nothing is pinned.
  const startKey = start ? `${start.lat},${start.lng}` : "";
  const firstStartRef = useRef(startKey);
  useEffect(() => {
    if (startKey === firstStartRef.current) return;
    firstStartRef.current = startKey;
    if (start && lat === null) mapRef.current?.setView([start.lat, start.lng], 14);
    // Only a new city should move the map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startKey]);

  return (
    // `isolate`: the overlay buttons stay inside the map and never cover the form's Save bar.
    <div className="relative isolate size-full">
      <div
        ref={containerRef}
        role="application"
        aria-label={label}
        className="isolate z-0 size-full focus-visible:outline-offset-[-3px]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-1/2 z-10 size-5 -translate-x-1/2 -translate-y-1/2 text-center text-lg leading-5 font-bold text-foreground/70"
      >
        +
      </span>
      <button
        type="button"
        onClick={() => {
          const centre = mapRef.current?.getCenter();
          if (centre) pick(centre);
        }}
        className="absolute top-2.5 right-2.5 z-10 min-h-11 rounded-full bg-card px-4 text-sm font-semibold whitespace-nowrap shadow-md"
      >
        Pin the middle (+)
      </button>
    </div>
  );
}

/**
 * One public transport route: each ride in its line's colour from stop to stop, walks dotted.
 * The timetable gives stops, not tracks, so lines run straight between them.
 */
export function RouteMap({
  route,
  from,
  to,
  label,
}: {
  route: TransitRoute;
  from: Coordinates;
  to: Coordinates;
  label: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    // The sheet around it scrolls, so the wheel mustn't zoom.
    const map = L.map(container, { center: [0, 0], zoom: 12, scrollWheelZoom: false });
    addBaseTiles(map);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;
    layer.clearLayers();
    let here: L.LatLngTuple = [from.lat, from.lng];
    const end: L.LatLngTuple = [to.lat, to.lng];
    const all: L.LatLngTuple[] = [here, end];
    const walk = (a: L.LatLngTuple, b: L.LatLngTuple) =>
      L.polyline([a, b], { className: "trip-route-walk", interactive: false }).addTo(layer);
    for (const step of route.steps.filter(isRide)) {
      const first = step.path[0]!;
      walk(here, first);
      // A pale edge keeps any line's colour readable on the map.
      L.polyline(step.path, { color: "#ffffff", weight: 8, interactive: false }).addTo(layer);
      L.polyline(step.path, {
        color: step.colour ?? "#1f5c45",
        weight: 5,
        interactive: false,
      }).addTo(layer);
      here = step.path.at(-1)!;
      all.push(...step.path);
      for (const at of [first, here])
        L.circleMarker(at, {
          radius: 5,
          color: "#1b1b1b",
          weight: 2,
          fillColor: "#ffffff",
          fillOpacity: 1,
          interactive: false,
        }).addTo(layer);
    }
    walk(here, end);
    L.marker(end, {
      interactive: false,
      keyboard: false,
      icon: L.divIcon({
        className: "",
        html: '<span class="trip-pin-wrap"><span class="trip-pin" data-selected="true"></span></span>',
        iconSize: [36, 36],
        iconAnchor: [18, 36],
      }),
    }).addTo(layer);
    const fit = () => {
      map.invalidateSize();
      map.fitBounds(L.latLngBounds(all), { padding: [30, 30], maxZoom: 16 });
    };
    fit();
    // The sheet may still be opening, or the phone unfolding.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    if (containerRef.current) observer?.observe(containerRef.current);
    return () => observer?.disconnect();
  }, [route, from.lat, from.lng, to.lat, to.lng]);

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={label}
      className="isolate z-0 size-full"
    />
  );
}
