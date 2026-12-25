/**
 * The details arrival cards ask for (passport, contact, flight, stay), typed once and reused
 * for every country. They stay on this device: nothing here is ever sent to Wayfare's server.
 * Keys carry the account's id, and signing out removes them with every other `wayfare:` key.
 */
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

/** One person: about them and their passport. */
export const PERSON_KEYS = [
  "fullName",
  "passportNumber",
  "nationality",
  "sex",
  "birthDate",
  "birthCountry",
  "identityCard",
  "passportIssued",
  "passportExpiry",
  "passportPlace",
  "occupation",
  "phone",
  "email",
  "homeCountry",
  "homeCity",
  "homeAddress",
] as const;
/** One arrival, the same for everyone travelling together. */
export const STAY_KEYS = [
  "arriveDate",
  "leaveDate",
  "flightIn",
  "boardedAt",
  "flightOut",
  "nextStop",
  "stayName",
  "stayAddress",
  "stayCity",
  "stayPostcode",
  "stayPhone",
] as const;

export type PersonKey = (typeof PERSON_KEYS)[number];
export type StayKey = (typeof STAY_KEYS)[number];
export type DetailKey = PersonKey | StayKey;
/**
 * An answer only one country's form asks for: "own:purpose" with the stay, "own:TH:family" with
 * the person (a name is split differently by each country's form).
 */
export type OwnKey = `own:${string}`;
export type PersonDetails = Partial<Record<PersonKey | OwnKey, string>>;
export type StayDetails = Partial<Record<StayKey | OwnKey, string>>;

const isOwn = (key: string) => key.startsWith("own:");
export const isPersonKey = (key: string): key is PersonKey =>
  (PERSON_KEYS as readonly string[]).includes(key);
const isStayKey = (key: string) => (STAY_KEYS as readonly string[]).includes(key) || isOwn(key);

export interface Traveller extends PersonDetails {
  id: string;
}

interface Saved {
  travellers: Traveller[];
  /** By stay (see `stayId`). */
  stays: Record<string, StayDetails>;
}

const EMPTY: Saved = { travellers: [], stays: {} };
const keyFor = (userId: string) => `wayfare:traveller-details:${userId}`;
const listeners = new Set<() => void>();
/** The last text read and what it parsed to, so snapshots stay the same object. */
let seen: { key: string; raw: string | null; value: Saved } | null = null;

function onlyText(value: unknown, wanted: (key: string) => boolean): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value).filter(([key, text]) => wanted(key) && typeof text === "string"),
  );
}

function parse(raw: string | null): Saved {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as { travellers?: unknown; stays?: unknown } | null;
    const people = Array.isArray(value?.travellers) ? value.travellers : [];
    const stays = value?.stays && typeof value.stays === "object" ? value.stays : {};
    return {
      travellers: people
        .filter((p): p is { id: string } => typeof (p as { id?: unknown } | null)?.id === "string")
        .map((p) => ({ id: p.id, ...onlyText(p, (key) => isPersonKey(key) || isOwn(key)) })),
      stays: Object.fromEntries(
        Object.entries(stays).map(([key, stay]) => [key, onlyText(stay, isStayKey)]),
      ),
    };
  } catch {
    return EMPTY;
  }
}

function read(userId: string): Saved {
  const key = keyFor(userId);
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    // Storage blocked: work from memory below.
    if (seen?.key === key) return seen.value;
  }
  if (seen?.key !== key || seen.raw !== raw) seen = { key, raw, value: parse(raw) };
  return seen.value;
}

/** False when this browser won't keep it (storage blocked or full). */
function write(userId: string, value: Saved): boolean {
  const key = keyFor(userId);
  const raw = JSON.stringify(value);
  let kept = true;
  try {
    localStorage.setItem(key, raw);
  } catch {
    kept = false;
  }
  seen = { key, raw, value };
  listeners.forEach((listener) => listener());
  return kept;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/**
 * Names one visit. A trip that enters a country twice has two, each with its own flight and
 * hotel. Counted rather than dated, so moving the trip doesn't lose what was typed.
 */
export const stayId = (tripId: string, country: string, visit: number) =>
  `${tripId}:${country}${visit > 0 ? `:${visit + 1}` : ""}`;

/** Changes are laid over what's saved now, so another tab's edits aren't undone. */
function changePerson(userId: string, id: string, changes: PersonDetails) {
  const now = read(userId);
  const travellers = now.travellers.some((t) => t.id === id)
    ? now.travellers.map((t) => (t.id === id ? { ...t, ...changes } : t))
    : [...now.travellers, { id, ...changes }];
  return write(userId, { ...now, travellers });
}

function changeStay(userId: string, stay: string, changes: StayDetails) {
  const now = read(userId);
  return write(userId, {
    ...now,
    stays: { ...now.stays, [stay]: { ...now.stays[stay], ...changes } },
  });
}

export type TravellerBook = ReturnType<typeof useTravellers>;

/**
 * The people whose details are kept here and which one is on screen. Held by the screen as a
 * whole, so looking at the sample or another country doesn't switch to someone else.
 */
export function useTravellers(userId: string) {
  const saved = useSyncExternalStore(
    subscribe,
    useCallback(() => read(userId), [userId]),
    () => EMPTY,
  );
  const [chosen, setChosen] = useState<string | null>(null);
  // Someone not saved yet. The id is new each time, so nothing typed for the last one lingers.
  const [blank, setBlank] = useState<Traveller>(() => ({ id: crypto.randomUUID() }));
  const [adding, setAdding] = useState(false);

  return useMemo(() => {
    const { travellers, stays } = saved;
    const person: Traveller = adding
      ? blank
      : (travellers.find((t) => t.id === chosen) ?? travellers[0] ?? blank);
    return {
      person,
      /** Everyone saved, and the new person while they're being added. */
      people: adding ? [...travellers, blank] : travellers,
      isNew: !travellers.some((t) => t.id === person.id),
      choose(id: string) {
        setAdding(adding && id === blank.id);
        setChosen(id);
      },
      addNew: () => setAdding(true),
      /** False when this browser wouldn't keep it. */
      savePerson(changes: PersonDetails): boolean {
        const kept = changePerson(userId, person.id, changes);
        setChosen(person.id);
        if (person.id === blank.id) {
          setAdding(false);
          setBlank({ id: crypto.randomUUID() });
        }
        return kept;
      },
      forget(id: string) {
        const now = read(userId);
        write(userId, { ...now, travellers: now.travellers.filter((t) => t.id !== id) });
        setChosen(null);
      },
      stay: (id: string): StayDetails => stays[id] ?? {},
      saveStay: (id: string, changes: StayDetails) => changeStay(userId, id, changes),
    };
  }, [saved, userId, chosen, blank, adding]);
}

/** What to call someone in a list: "Nur Aisyah Binti…" from the passport's capitals. */
export function travellerLabel(traveller: PersonDetails): string {
  return (traveller.fullName ?? "")
    .toLowerCase()
    .replace(
      /(^|[\s'/-])(\p{L})/gu,
      (_, before: string, letter: string) => before + letter.toUpperCase(),
    );
}
