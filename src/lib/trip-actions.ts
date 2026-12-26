/**
 * Every change a screen makes to a trip goes through here, as ops on the trip's store.
 * Screens never build ops by hand, so the shape stays in one place.
 */
import {
  positionAt,
  positionBetween,
  type Category,
  type ChecklistItem,
  type Day,
  type Destination,
  type Place,
  type Slot,
  type Stop,
  type Trip,
} from "@/lib/model";
import { getTripStore, type TripStore } from "@/lib/trip-store";

export const newRowId = () => crypto.randomUUID();

type PlaceFields = Partial<
  Omit<Place, "id" | "version" | "deleted" | "updatedAt" | "updatedBy" | "addedBy">
>;

function lastPosition(rows: { position: number }[]): number | undefined {
  return rows.length ? Math.max(...rows.map((r) => r.position)) : undefined;
}

export function tripActions(tripId: string, store: TripStore = getTripStore(tripId)) {
  const snap = () => store.getSnapshot();

  return {
    // ---- trip ----
    updateTrip(
      fields: Partial<Pick<Trip, "title" | "startDate" | "endDate" | "travellers" | "currencies">>,
    ) {
      store.apply([{ op: "trip", fields }]);
    },

    /** Choose the money used in one country of the trip. */
    setCountryCurrency(countryCode: string, currency: string) {
      const current = snap().trip?.currencies ?? {};
      if (current[countryCode] === currency) return;
      store.apply([
        { op: "trip", fields: { currencies: { ...current, [countryCode]: currency } } },
      ]);
    },

    // ---- destinations ----
    addDestination(
      fields: Pick<Destination, "countryCode"> &
        Partial<Pick<Destination, "city" | "lat" | "lng" | "osmRef">>,
    ) {
      const id = newRowId();
      store.apply([
        {
          op: "put",
          type: "destination",
          id,
          fields: {
            ...fields,
            position: positionBetween(lastPosition(snap().destinations), undefined),
          },
        },
      ]);
      return id;
    },
    updateDestination(
      id: string,
      fields: Partial<Pick<Destination, "city" | "lat" | "lng" | "osmRef" | "position">>,
    ) {
      store.apply([{ op: "put", type: "destination", id, fields }]);
    },
    removeDestination(id: string) {
      store.apply([{ op: "del", type: "destination", id }]);
    },

    // ---- days ----
    addDay(fields: Partial<Pick<Day, "date" | "destinationId" | "label" | "startPlaceId">> = {}) {
      const id = newRowId();
      store.apply([
        {
          op: "put",
          type: "day",
          id,
          fields: { ...fields, position: positionBetween(lastPosition(snap().days), undefined) },
        },
      ]);
      return id;
    },
    updateDay(
      id: string,
      fields: Partial<
        Pick<Day, "date" | "destinationId" | "label" | "startPlaceId" | "ride" | "position">
      >,
    ) {
      store.apply([{ op: "put", type: "day", id, fields }]);
    },
    removeDay(id: string) {
      store.apply([{ op: "del", type: "day", id }]);
    },

    // ---- stops ----
    addStop(
      dayId: string,
      fields: {
        placeId?: string;
        text?: string;
        slot?: Slot | null;
        time?: string | null;
        notes?: string | null;
      },
      at?: { after?: string },
    ) {
      const dayStops = snap().stops.filter((s) => s.dayId === dayId);
      let position: number;
      if (at?.after) {
        const index = dayStops.findIndex((s) => s.id === at.after);
        position = positionBetween(dayStops[index]?.position, dayStops[index + 1]?.position);
      } else {
        position = positionBetween(lastPosition(dayStops), undefined);
      }
      const id = newRowId();
      store.apply([
        {
          op: "put",
          type: "stop",
          id,
          fields: {
            dayId,
            kind: fields.placeId ? "place" : "note",
            placeId: fields.placeId ?? null,
            text: fields.text ?? null,
            slot: fields.slot ?? null,
            time: fields.time ?? null,
            notes: fields.notes ?? null,
            done: false,
            position,
          },
        },
      ]);
      return id;
    },
    updateStop(
      id: string,
      fields: Partial<
        Pick<Stop, "text" | "slot" | "time" | "notes" | "done" | "branchId" | "placeId" | "travel">
      >,
    ) {
      store.apply([{ op: "put", type: "stop", id, fields }]);
    },
    removeStop(id: string) {
      store.apply([{ op: "del", type: "stop", id }]);
    },
    /** Put a stop at `index` among its day's stops (drag and drop). */
    moveStopTo(id: string, index: number) {
      const all = snap().stops;
      const stop = all.find((s) => s.id === id);
      if (!stop) return;
      const dayStops = all.filter((s) => s.dayId === stop.dayId);
      if (dayStops.findIndex((s) => s.id === id) === index) return;
      const position = positionAt(dayStops, id, index);
      store.apply([{ op: "put", type: "stop", id, fields: { position } }]);
    },
    /** Move a stop up or down within its day, or to another day (its end, or a given position). */
    moveStop(id: string, to: { direction: "up" | "down" } | { dayId: string; position?: number }) {
      const all = snap().stops;
      const stop = all.find((s) => s.id === id);
      if (!stop) return;
      if ("dayId" in to) {
        // Without a position (e.g. dropped on a day), the stop goes to the end of that day.
        const target = all.filter((s) => s.dayId === to.dayId && s.id !== id);
        const position = to.position ?? positionBetween(lastPosition(target), undefined);
        store.apply([{ op: "put", type: "stop", id, fields: { dayId: to.dayId, position } }]);
        return;
      }
      const dayStops = all.filter((s) => s.dayId === stop.dayId);
      const index = dayStops.findIndex((s) => s.id === id);
      const position =
        to.direction === "up"
          ? index <= 0
            ? null
            : positionBetween(dayStops[index - 2]?.position, dayStops[index - 1]!.position)
          : index >= dayStops.length - 1
            ? null
            : positionBetween(dayStops[index + 1]!.position, dayStops[index + 2]?.position);
      if (position === null) return;
      store.apply([{ op: "put", type: "stop", id, fields: { position } }]);
    },

    // ---- places ----
    addPlace(fields: PlaceFields & { name: string; category: Category }) {
      const id = newRowId();
      store.apply([
        { op: "put", type: "place", id, fields: { branches: [], visited: false, ...fields } },
      ]);
      return id;
    },
    updatePlace(id: string, fields: PlaceFields) {
      store.apply([{ op: "put", type: "place", id, fields }]);
    },
    removePlace(id: string) {
      store.apply([{ op: "del", type: "place", id }]);
    },
    toggleVisited(id: string) {
      const place = snap().places.find((p) => p.id === id);
      if (place)
        store.apply([{ op: "put", type: "place", id, fields: { visited: !place.visited } }]);
    },
    /** Personal ★ list: saved for this member only. */
    toggleStar(placeId: string) {
      const starred = snap().prefs.starred;
      void store.setPrefs({
        starred: starred.includes(placeId)
          ? starred.filter((s) => s !== placeId)
          : [...starred, placeId],
      });
    },
    setWalkLimit(km: number) {
      void store.setPrefs({ walkLimitKm: km });
    },

    // ---- photos ----
    removePhoto(id: string) {
      store.apply([{ op: "del", type: "photo", id }]);
    },

    // ---- comments ----
    addComment(target: { stopId?: string; placeId?: string }, body: string) {
      const id = newRowId();
      store.apply([
        {
          op: "put",
          type: "comment",
          id,
          fields: { body, stopId: target.stopId ?? null, placeId: target.placeId ?? null },
        },
      ]);
      return id;
    },
    removeComment(id: string) {
      store.apply([{ op: "del", type: "comment", id }]);
    },

    // ---- checklist ----
    addChecklistItem(
      label: string,
      options: { personal: boolean; category?: string | null; done?: boolean },
    ) {
      const list = snap().checklist;
      const id = newRowId();
      store.apply([
        {
          op: "put",
          type: "checklist",
          id,
          fields: {
            label,
            personal: options.personal,
            category: options.category ?? null,
            done: options.done ?? false,
            position: positionBetween(lastPosition(list), undefined),
          },
        },
      ]);
      return id;
    },
    updateChecklistItem(
      id: string,
      fields: Partial<Pick<ChecklistItem, "label" | "category" | "done">>,
    ) {
      store.apply([{ op: "put", type: "checklist", id, fields }]);
    },
    removeChecklistItem(id: string) {
      store.apply([{ op: "del", type: "checklist", id }]);
    },
  };
}

export type TripActions = ReturnType<typeof tripActions>;
