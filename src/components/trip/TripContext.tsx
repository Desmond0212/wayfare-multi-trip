import { createContext, useContext, type ReactNode } from "react";
import type { Me } from "@/lib/api-client";
import { tripActions, type TripActions } from "@/lib/trip-actions";
import { getTripStore, type TripSnapshot } from "@/lib/trip-store";

export interface TripContextValue {
  tripId: string;
  /** Everything on this device for the trip; updates live as changes arrive. */
  trip: TripSnapshot;
  actions: TripActions;
  /** The signed-in person; a stand-in (`guestMe`) for a guest without an account. */
  me: Me;
}

const Context = createContext<TripContextValue | null>(null);

export function TripProvider({
  value,
  children,
}: {
  value: TripContextValue;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** The open trip. Only valid inside /trips/$tripId screens. */
export function useTrip(): TripContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useTrip() used outside a trip screen");
  return value;
}

export function makeActions(tripId: string, guestToken: string | null = null): TripActions {
  return tripActions(tripId, getTripStore(tripId, guestToken));
}
