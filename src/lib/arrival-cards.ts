/**
 * Arrival cards: when each country of a trip needs one, and the cards people saved.
 *
 * Saved cards carry passport details, so they stay out of trip-store (which syncs to everyone,
 * exports and copies). This module talks to its own API and keeps an offline copy on the
 * device, because the QR code is shown at immigration, often before there's a signal.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HttpError, apiFetch } from "@/lib/api-client";
import { addDays } from "@/lib/calendar";
import {
  cardFilePath,
  copiesMark,
  forgetOtherCardFiles,
  rememberCardFile,
  rememberCardList,
  savedCardFile,
  savedCardList,
} from "@/lib/card-files";
import type { ArrivalCard, Day, Destination } from "@/lib/model";

// ---------- when ----------

export interface Stay {
  arrive: string;
  /** The day the trip moves on or ends; null when unknown. */
  leave: string | null;
}

export interface CountryArrivals {
  countryCode: string;
  /** Each time the trip enters the country, earliest first; empty when no date is known. */
  stays: Stay[];
}

/** The trip's countries in the order they're reached, with every arrival (A, B, then A again). */
export function tripArrivals(
  trip: { startDate: string | null; endDate: string | null } | null,
  destinations: Pick<Destination, "id" | "countryCode" | "position">[],
  days: Pick<Day, "date" | "destinationId">[],
): CountryArrivals[] {
  const ordered = [...destinations].sort((a, b) => a.position - b.position);
  const countryOf = new Map(ordered.map((d) => [d.id, d.countryCode]));
  const visits: (Stay & { country: string })[] = [];
  const dated = days
    .filter((d): d is typeof d & { date: string } => d.date !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const day of dated) {
    const country = day.destinationId ? countryOf.get(day.destinationId) : undefined;
    const last = visits.at(-1);
    if (!country || country === last?.country) continue;
    if (last) last.leave = day.date;
    visits.push({ country, arrive: day.date, leave: null });
  }
  const first = ordered[0]?.countryCode;
  // Before any day is linked to a city, the trip starts in its first country.
  if (!visits.length && first && trip?.startDate)
    visits.push({ country: first, arrive: trip.startDate, leave: null });
  const last = visits.at(-1);
  const codes = [...new Set(ordered.map((d) => d.countryCode))];
  // The trip's end is the way out of the last country, once every country has its days.
  if (last && trip?.endDate && codes.every((c) => visits.some((v) => v.country === c)))
    last.leave = trip.endDate;

  return codes
    .map((countryCode) => ({
      countryCode,
      stays: visits
        .filter((v) => v.country === countryCode)
        .map(({ arrive, leave }) => ({ arrive, leave })),
    }))
    .sort((a, b) => (a.stays[0]?.arrive ?? "9999").localeCompare(b.stays[0]?.arrive ?? "9999"));
}

export type CardTiming =
  | { state: "no-date" }
  /** The form isn't open yet for this arrival. */
  | { state: "early"; arrival: string; opens: string }
  /** `opens` is null when the country sets no earliest day. */
  | { state: "open"; arrival: string; opens: string | null }
  | { state: "past"; arrival: string };

/** Where the next arrival stands. `opensDaysBefore` counts calendar days before arrival. */
export function cardTiming(
  stays: Stay[],
  opensDaysBefore: number | null,
  today: string,
): CardTiming {
  const last = stays.at(-1);
  if (!last) return { state: "no-date" };
  const arrival = stays.find((s) => s.arrive >= today)?.arrive;
  if (!arrival) return { state: "past", arrival: last.arrive };
  if (opensDaysBefore === null) return { state: "open", arrival, opens: null };
  const opens = addDays(arrival, -opensDaysBefore);
  return today < opens ? { state: "early", arrival, opens } : { state: "open", arrival, opens };
}

/** Which visit the traveller is preparing for: the next one, or the last once all are past. */
export function currentVisit(stays: Stay[], today: string): number {
  const next = stays.findIndex((s) => s.arrive >= today);
  return next === -1 ? Math.max(0, stays.length - 1) : next;
}

/**
 * The person's own cards for the visit they're preparing. A companion's shared card doesn't
 * count, and neither does a card from an earlier visit: each entry needs its own. A date that
 * is only a little off (the trip moved by a day) still counts.
 */
export function cardsForVisit(
  cards: ArrivalCard[],
  myUserId: string,
  stays: Stay[],
  today: string,
): ArrivalCard[] {
  const before = stays[currentVisit(stays, today) - 1];
  return cards.filter(
    (c) => c.userId === myUserId && (!before || !c.arrivalDate || c.arrivalDate > before.arrive),
  );
}

// ---------- saved cards ----------

/** The card's file: this device's copy first, so it opens without a signal. */
export async function cardFile(tripId: string, card: ArrivalCard): Promise<Blob> {
  const mark = copiesMark();
  const copy = await savedCardFile(tripId, card.id);
  if (copy) return copy;
  const response = await fetch(cardFilePath(card.id), { credentials: "same-origin" });
  if (!response.ok) throw new HttpError(response.status, "card-file-unavailable");
  const blob = await response.blob();
  await rememberCardFile(tripId, card.id, blob, mark);
  return blob;
}

/** Makes this device's copies match the list: removed cards are forgotten, new files fetched. */
async function syncFiles(tripId: string, cards: ArrivalCard[]) {
  const withFile = cards.filter((c) => c.mime);
  await forgetOtherCardFiles(
    tripId,
    withFile.map((c) => c.id),
  );
  for (const card of withFile) await cardFile(tripId, card).catch(() => {});
}

const queryKey = (tripId: string) => ["arrival-cards", tripId];

async function fetchCards(tripId: string): Promise<ArrivalCard[]> {
  const mark = copiesMark();
  const { cards } = await apiFetch<{ cards: ArrivalCard[] }>(`/api/trips/${tripId}/arrival-cards`);
  rememberCardList(tripId, cards, mark);
  if (mark === copiesMark()) void syncFiles(tripId, cards).catch(() => {});
  return cards;
}

/** My saved cards for the trip and the ones shared with it; this device's copy when offline. */
export function useArrivalCards(tripId: string) {
  return useQuery({
    queryKey: queryKey(tripId),
    queryFn: () => fetchCards(tripId),
    initialData: () => savedCardList<ArrivalCard>(tripId),
    initialDataUpdatedAt: 0,
    retry: 1,
    // Fail rather than wait when offline, so the screen can say why no cards show.
    networkMode: "always",
    refetchOnReconnect: "always",
  });
}

export interface NewCard {
  countryCode: string;
  traveller: string;
  reference: string;
  arrivalDate: string | null;
  shared: boolean;
  file: Blob | null;
}

export function useCardActions(tripId: string) {
  const queryClient = useQueryClient();
  /**
   * Shows the server's answer straight away, here and in the offline list. The refresh after it
   * may fail on a weak signal, and the screen must not go on showing the old state.
   */
  async function show(change: (cards: ArrivalCard[]) => ArrivalCard[]) {
    const next = change(queryClient.getQueryData<ArrivalCard[]>(queryKey(tripId)) ?? []);
    queryClient.setQueryData(queryKey(tripId), next);
    rememberCardList(tripId, next);
    await queryClient.invalidateQueries({ queryKey: queryKey(tripId) });
  }
  const base = `/api/trips/${tripId}/arrival-cards`;
  return {
    /** `offline` says whether the card now opens on this device without a signal. */
    async add(card: NewCard): Promise<{ card: ArrivalCard; offline: boolean }> {
      const mark = copiesMark();
      const form = new FormData();
      form.set("country", card.countryCode);
      form.set("traveller", card.traveller);
      form.set("reference", card.reference);
      form.set("arrivalDate", card.arrivalDate ?? "");
      form.set("shared", card.shared ? "1" : "0");
      if (card.file) form.set("file", card.file, "card");
      const saved = await apiFetch<{ card: ArrivalCard }>(base, { method: "POST", body: form });
      const offline = card.file
        ? await rememberCardFile(tripId, saved.card.id, card.file, mark)
        : true;
      if (mark === copiesMark()) await show((cards) => [...cards, saved.card]);
      return { card: saved.card, offline };
    },
    async setShared(cardId: string, shared: boolean) {
      const { card } = await apiFetch<{ card: ArrivalCard }>(`${base}/${cardId}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ shared }),
      });
      await show((cards) => cards.map((c) => (c.id === card.id ? card : c)));
    },
    async remove(cardId: string) {
      await apiFetch(`${base}/${cardId}`, { method: "DELETE" });
      await show((cards) => cards.filter((c) => c.id !== cardId));
    },
  };
}

export function cardFileName(card: ArrivalCard): string {
  const who = card.traveller
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  const ending =
    card.mime === "application/pdf"
      ? "pdf"
      : (card.mime?.split("/")[1] ?? "txt").replace("jpeg", "jpg");
  return `arrival-card-${card.countryCode.toLowerCase()}${who ? `-${who}` : ""}.${ending}`;
}
