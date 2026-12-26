/**
 * The trip on this device. Every trip a traveller opens gets one store that:
 * - keeps a copy in localStorage so the trip opens offline,
 * - applies changes at once (optimistically) and queues them for the server,
 * - sends the queue about a second after the last change, and again when the signal is back,
 * - asks the server for "everything after version N" every 5 seconds while on screen.
 *
 * The last change to reach the server wins per field; different rows never overwrite each other.
 *
 * A trip opened with its view-only link, without an account, has a store of its own: another
 * address, another copy on the device, and nothing it does is sent.
 */
import { useSyncExternalStore } from "react";
import { forgetAllCardFiles, forgetTripCards } from "@/lib/card-files";
import { forgetAllGuestLinks, forgetGuestLink, guestLink, guestLinks } from "@/lib/guest-links";
import { forgetSaved } from "@/lib/saved";
import { THEME_KEY } from "@/lib/theme";
import type {
  ChecklistItem,
  Comment,
  Day,
  Destination,
  EntityMap,
  EntityType,
  Member,
  MyTripPrefs,
  Op,
  Photo,
  Place,
  Stop,
  Trip,
  TripRole,
  TripStateResponse,
} from "@/lib/model";

const STORAGE_PREFIX = "wayfare:trip:";
/** Apart from a member's copy, which may hold comments, lists and changes not sent yet. */
const GUEST_STORAGE_PREFIX = "wayfare:guest-trip:";
const POLL_MS = 5_000;
/** Guests only look, and there can be many: the free plan has a daily number of requests. */
const GUEST_POLL_MS = 30_000;
const FLUSH_DELAY_MS = 800;
const MAX_BATCH = 100;

export type SyncStatus =
  | "loading"
  | "synced"
  | "saving"
  | "offline"
  /** The free daily database limit was reached; changes wait until the reset. */
  | "paused"
  /** The server refused a change (for example after a role change). */
  | "error"
  /** The trip was deleted, or this person was removed from it. */
  | "gone";

export interface TripSnapshot {
  tripId: string;
  /** True once there is any copy of the trip (from this device or the server). */
  loaded: boolean;
  version: number;
  trip: Trip | null;
  myRole: TripRole | null;
  canEdit: boolean;
  /** Opened with a view-only link, without an account. Stars and settings stay on the device. */
  guest: boolean;
  members: Member[];
  /** People outside the group can look too: the trip has a working view-only link. */
  viewLinkOn: boolean;
  prefs: MyTripPrefs;
  destinations: Destination[];
  days: Day[];
  stops: Stop[];
  places: Place[];
  photos: Photo[];
  comments: Comment[];
  checklist: ChecklistItem[];
  status: SyncStatus;
  /** When status is "paused": when syncing can resume (ms since epoch). */
  pausedUntil: number | null;
  pendingCount: number;
  lastSyncedAt: number | null;
  errorMessage: string | null;
}

type Rows = { [K in EntityType]: Map<string, EntityMap[K]> };

interface Persisted {
  version: number;
  trip: Trip | null;
  myRole: TripRole | null;
  members: Member[];
  viewLinkOn?: boolean;
  prefs: MyTripPrefs;
  rows: { [K in EntityType]?: EntityMap[K][] };
  pending: Op[];
  lastSyncedAt: number | null;
}

let currentUserId: string | null = null;

/** The signed-in person, so optimistic rows (comments, personal items) show as theirs. */
export function setCurrentUser(userId: string | null) {
  currentUserId = userId;
}

const EMPTY_PREFS: MyTripPrefs = { starred: [], walkLimitKm: 1.2 };
const ENTITY_TYPES: EntityType[] = [
  "destination",
  "day",
  "stop",
  "place",
  "photo",
  "comment",
  "checklist",
];

function emptyRows(): Rows {
  return {
    destination: new Map(),
    day: new Map(),
    stop: new Map(),
    place: new Map(),
    photo: new Map(),
    comment: new Map(),
    checklist: new Map(),
  };
}

function byPosition<T extends { position: number; id: string }>(a: T, b: T) {
  return a.position - b.position || a.id.localeCompare(b.id);
}

/** Next 00:00 UTC, when D1's free daily limits reset. */
export function nextUtcMidnight(now = Date.now()): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
}

class HttpFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "same-origin", ...init });
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new HttpFailure(response.status, body.error ?? "request-failed");
  return body as T;
}

export class TripStore {
  readonly tripId: string;
  /** The view-only link this trip was opened with; null for its members. */
  private readonly guestToken: string | null;
  private version = 0;
  private trip: Trip | null = null;
  private myRole: TripRole | null = null;
  private members: Member[] = [];
  private viewLinkOn = false;
  private prefs: MyTripPrefs = EMPTY_PREFS;
  private rows: Rows = emptyRows();
  private pending: Op[] = [];
  private inFlight: Op[] = [];
  private status: SyncStatus = "loading";
  private pausedUntil: number | null = null;
  private lastSyncedAt: number | null = null;
  private errorMessage: string | null = null;
  private listeners = new Set<() => void>();
  private snapshot: TripSnapshot | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private retryMs = 5_000;
  /** The answer that is on its way, if any. */
  private polling: Promise<void> | null = null;
  /** Asked to refresh while an answer was on its way: that one may be from before the change. */
  private pollAgain = false;
  /** The server has said that this person is on the trip. */
  private confirmed = false;
  /** This trip has been saved on the device. */
  private kept = false;
  /** A guest starred something here, and it isn't in the device's copy yet. */
  private prefsUnsaved = false;
  private flushing = false;
  private users = 0;

  constructor(tripId: string, guestToken: string | null = null) {
    this.tripId = tripId;
    this.guestToken = guestToken;
    this.restore();
  }

  // ---------- React ----------

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): TripSnapshot => {
    if (!this.snapshot) this.snapshot = this.buildSnapshot();
    return this.snapshot;
  };

  private changed(persist = true) {
    this.snapshot = null;
    if (persist) this.persist();
    for (const listener of this.listeners) listener();
  }

  private buildSnapshot(): TripSnapshot {
    const live = <K extends EntityType>(type: K) =>
      [...this.rows[type].values()].filter((row) => !row.deleted) as EntityMap[K][];
    return {
      tripId: this.tripId,
      loaded: this.trip !== null,
      version: this.version,
      trip: this.trip,
      myRole: this.myRole,
      canEdit: this.myRole === "owner" || this.myRole === "editor",
      guest: this.guestToken !== null,
      members: this.members,
      viewLinkOn: this.viewLinkOn,
      prefs: this.prefs,
      destinations: live("destination").sort(byPosition),
      days: live("day").sort(byPosition),
      stops: live("stop").sort(byPosition),
      places: live("place").sort((a, b) => a.name.localeCompare(b.name)),
      photos: this.guestToken
        ? live("photo").map((p) => ({ ...p, url: `/api/view/${this.guestToken}/photos/${p.id}` }))
        : live("photo"),
      comments: live("comment").sort((a, b) => a.createdAt - b.createdAt),
      checklist: live("checklist").sort(byPosition),
      status: this.status,
      pausedUntil: this.pausedUntil,
      pendingCount: this.pending.length + this.inFlight.length,
      lastSyncedAt: this.lastSyncedAt,
      errorMessage: this.errorMessage,
    };
  }

  // ---------- device copy ----------

  private get storageKey() {
    return `${this.guestToken ? GUEST_STORAGE_PREFIX : STORAGE_PREFIX}${this.tripId}`;
  }

  private restore() {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as Persisted;
      this.kept = true;
      // Saved before members were told about the view-only link: read the whole trip once.
      const older = !this.guestToken && saved.viewLinkOn === undefined;
      this.version = older ? 0 : (saved.version ?? 0);
      this.trip = saved.trip ?? null;
      this.myRole = saved.myRole ?? null;
      this.members = saved.members ?? [];
      this.viewLinkOn = saved.viewLinkOn ?? false;
      this.prefs = saved.prefs ?? EMPTY_PREFS;
      this.pending = Array.isArray(saved.pending) ? saved.pending : [];
      this.lastSyncedAt = saved.lastSyncedAt ?? null;
      for (const type of ENTITY_TYPES) {
        for (const row of saved.rows?.[type] ?? []) {
          (this.rows[type] as Map<string, unknown>).set(row.id, row);
        }
      }
      // Re-apply queued changes on top of the saved copy.
      for (const op of this.pending) this.applyLocal(op);
      if (this.trip) this.status = this.pending.length ? "saving" : "synced";
    } catch {
      // A damaged copy is ignored; the server copy replaces it.
    }
  }

  private persist() {
    if (typeof window === "undefined" || !this.trip) return;
    // Signed out in another tab: this one must not write the trip back.
    if (this.kept && window.localStorage.getItem(this.storageKey) === null) return;
    this.readGuestPrefs();
    const data: Persisted = {
      version: this.version,
      trip: this.trip,
      myRole: this.myRole,
      members: this.members,
      viewLinkOn: this.viewLinkOn,
      prefs: this.prefs,
      rows: Object.fromEntries(
        ENTITY_TYPES.map((type) => [type, [...this.rows[type].values()].filter((r) => !r.deleted)]),
      ),
      pending: [...this.inFlight, ...this.pending],
      lastSyncedAt: this.lastSyncedAt,
    };
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify(data));
      this.kept = true;
      this.prefsUnsaved = false;
    } catch {
      // Storage full or blocked: the trip still works online.
    }
  }

  /**
   * What a guest starred is kept nowhere but on this device, and another window may have saved
   * more since this one read it.
   */
  private readGuestPrefs() {
    if (!this.guestToken || this.prefsUnsaved) return;
    this.prefs = savedPrefs(this.storageKey) ?? this.prefs;
  }

  /**
   * Takes the trip off this device. What a guest starred is their own: it stays for when they get
   * a new link, or join.
   */
  private dropCopy() {
    this.readGuestPrefs();
    const theirs = this.guestToken !== null && savedPrefs(this.storageKey) !== null;
    removeCopy(this.storageKey);
    if (!theirs || Object.keys(changedPrefs(this.prefs)).length === 0) return;
    try {
      window.localStorage.setItem(this.storageKey, JSON.stringify({ prefs: this.prefs }));
    } catch {
      // Storage full or blocked: they last until the page is closed.
    }
  }

  // ---------- local changes ----------

  private applyLocal(op: Op) {
    const now = Date.now();
    if (op.op === "trip") {
      if (this.trip) this.trip = { ...this.trip, ...op.fields } as Trip;
      return;
    }
    const map = this.rows[op.type] as unknown as Map<string, Record<string, unknown>>;
    if (op.op === "del") {
      const row = map.get(op.id);
      if (row) map.set(op.id, { ...row, deleted: true });
      if (op.type === "day" || op.type === "place") {
        const key = op.type === "day" ? "dayId" : "placeId";
        for (const [id, stop] of this.rows.stop) {
          if (stop[key] === op.id) this.rows.stop.set(id, { ...stop, deleted: true });
        }
      }
      return;
    }
    const existing = map.get(op.id);
    const fields = { ...op.fields };
    if (op.type === "checklist" && "personal" in fields) {
      fields["ownerUserId"] = fields["personal"] ? (currentUserId ?? "me") : null;
      delete fields["personal"];
    }
    map.set(op.id, {
      ...(existing ?? defaults(op.type)),
      ...fields,
      id: op.id,
      deleted: false,
      updatedAt: now,
    });
  }

  /** Apply changes now and queue them for the server. Viewers can only add their own extras. */
  apply(ops: Op[]) {
    if (!ops.length || this.guestToken) return;
    for (const op of ops) {
      this.applyLocal(op);
      this.pending.push(op);
    }
    if (this.status !== "paused" && this.status !== "gone") this.status = "saving";
    this.changed();
    this.scheduleFlush(FLUSH_DELAY_MS);
  }

  private scheduleFlush(delay: number) {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => void this.flush(), delay);
  }

  async flush(): Promise<void> {
    if (this.flushing || !this.pending.length) return;
    if (this.status === "paused" && this.pausedUntil && Date.now() < this.pausedUntil) {
      this.scheduleFlush(this.pausedUntil - Date.now() + 1000);
      return;
    }
    this.flushing = true;
    this.inFlight = this.pending.splice(0, MAX_BATCH);
    try {
      await request(`/api/trips/${this.tripId}/ops`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ops: this.inFlight }),
      });
      this.inFlight = [];
      this.retryMs = 5_000;
      this.errorMessage = null;
      this.status = this.pending.length ? "saving" : "synced";
      this.flushing = false;
      this.changed();
      if (this.pending.length) this.scheduleFlush(0);
      await this.poll();
    } catch (error) {
      this.flushing = false;
      this.handleFailure(error, "send");
    }
  }

  /**
   * The trip is closed to this person: they were removed, it was deleted, or the link they looked
   * with was turned off. The copy on this device goes too, so it doesn't open offline either.
   */
  private close() {
    this.status = "gone";
    this.trip = null;
    this.myRole = null;
    this.members = [];
    this.rows = emptyRows();
    this.pending = [];
    this.inFlight = [];
    this.version = 0;
    // The trip may have been opened with a newer link since, in another tab: that copy stays.
    const newer = this.guestToken !== null && guestLink(this.tripId);
    if (!newer || newer === this.guestToken) this.dropCopy();
    // Invited again later, all of this may be needed again.
    this.kept = false;
    this.confirmed = false;
    this.changed(false);
  }

  private handleFailure(error: unknown, during: "send" | "poll") {
    if (error instanceof HttpFailure) {
      if (this.guestToken && (error.status === 404 || error.status === 401)) {
        this.close();
        return;
      }
      if (error.code === "daily-limit") {
        this.pending.unshift(...this.inFlight);
        this.inFlight = [];
        this.status = "paused";
        this.pausedUntil = nextUtcMidnight();
        this.changed();
        this.scheduleFlush(this.pausedUntil - Date.now() + 1000);
        return;
      }
      if (error.code === "trip-not-found") {
        forgetTripCards(this.tripId);
        this.close();
        return;
      }
      if (error.status === 404) {
        this.inFlight = [];
        this.pending = [];
        this.status = "gone";
        this.changed();
        return;
      }
      if (error.status === 401) {
        this.pending.unshift(...this.inFlight);
        this.inFlight = [];
        this.status = "error";
        this.errorMessage = "You were signed out. Sign in again to save your changes.";
        this.changed();
        return;
      }
      if (during === "send" && error.status >= 400 && error.status < 500) {
        // The server won't take these changes (for example, your role changed). Drop them and
        // reload the trip so this device matches what everyone else sees.
        this.inFlight = [];
        this.status = "error";
        this.errorMessage =
          error.status === 403
            ? "Some changes weren't saved: you can't edit this trip anymore."
            : "Some changes couldn't be saved and were undone.";
        this.version = 0;
        this.changed();
        void this.poll();
        return;
      }
    }
    // Network trouble or a server error: keep everything and try again later.
    this.pending.unshift(...this.inFlight);
    this.inFlight = [];
    this.status = "offline";
    this.changed();
    if (during === "send") {
      this.scheduleFlush(this.retryMs);
      this.retryMs = Math.min(this.retryMs * 2, 60_000);
    }
  }

  // ---------- receiving changes ----------

  /**
   * Asks the server what changed. A trip that was closed to this person stays closed, until they
   * come back to it (`comingBack`): they may have been invited again, or have joined in another tab.
   */
  poll(comingBack = false): Promise<void> {
    this.polling ??= this.ask(comingBack).finally(() => {
      this.polling = null;
    });
    return this.polling;
  }

  private async ask(comingBack: boolean): Promise<void> {
    await this.askOnce(comingBack);
    while (this.pollAgain) {
      this.pollAgain = false;
      this.version = 0;
      await this.askOnce(true);
    }
  }

  private async askOnce(comingBack: boolean): Promise<void> {
    if (this.status === "paused" && this.pausedUntil && Date.now() < this.pausedUntil) return;
    // A view-only link that was turned off never works again.
    if (this.status === "gone" && (this.guestToken || !comingBack)) return;
    try {
      const since = this.trip ? this.version : 0;
      const data = await request<TripStateResponse>(
        this.guestToken
          ? `/api/view/${this.guestToken}/state?since=${since}`
          : `/api/trips/${this.tripId}/state?since=${since}`,
      );
      // A guest is always sent the whole trip, never a list of changes.
      this.merge(data, since === 0 || this.guestToken !== null);
      this.lastSyncedAt = Date.now();
      if (!this.guestToken && !this.confirmed) {
        // Whoever is on the trip needs no link to look at it, also once their session ends.
        this.confirmed = true;
        forgetGuestLink(this.tripId);
        clearGuestCopy(this.tripId);
      }
      // A refused change stays on screen until the next change or "Reload".
      if (this.status !== "error") {
        this.status = this.pending.length || this.inFlight.length ? "saving" : "synced";
      }
      this.pausedUntil = null;
      this.changed();
    } catch (error) {
      this.handleFailure(error, "poll");
    }
  }

  private merge(data: TripStateResponse, full: boolean) {
    this.version = data.version;
    if (data.unchanged) return;
    if (full) this.rows = emptyRows();
    if (data.trip) this.trip = data.trip;
    if (data.myRole) this.myRole = data.myRole;
    if (data.members) this.members = data.members;
    if (data.viewLinkOn !== undefined) this.viewLinkOn = data.viewLinkOn;
    if (data.prefs) this.prefs = data.prefs;
    for (const type of ENTITY_TYPES) {
      for (const row of data.rows?.[type] ?? []) {
        (this.rows[type] as Map<string, unknown>).set(row.id, row);
      }
    }
    // Changes still on their way win locally until the server has them.
    for (const op of [...this.inFlight, ...this.pending]) this.applyLocal(op);
  }

  // ---------- personal preferences ----------

  async setPrefs(next: Partial<MyTripPrefs>) {
    const previous = this.prefs;
    this.prefs = { ...this.prefs, ...next };
    this.prefsUnsaved = this.guestToken !== null;
    this.changed();
    if (this.guestToken) return;
    try {
      const saved = await request<{ prefs: MyTripPrefs }>(`/api/trips/${this.tripId}/prefs`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(next),
      });
      this.prefs = saved.prefs;
      this.changed();
    } catch {
      this.prefs = previous;
      this.errorMessage = "Couldn't save that on the server. Check your connection.";
      this.changed();
    }
  }

  // ---------- lifecycle ----------

  /** Start syncing while a screen shows this trip. Returns a stop function. */
  start(): () => void {
    this.users += 1;
    if (this.users === 1) {
      void this.poll(true);
      if (this.pending.length) this.scheduleFlush(0);
      const pollMs = this.guestToken ? GUEST_POLL_MS : POLL_MS;
      const tick = () => {
        this.pollTimer = setTimeout(async () => {
          if (typeof document === "undefined" || document.visibilityState === "visible") {
            await this.poll();
          }
          if (this.users > 0) tick();
        }, pollMs);
      };
      tick();
      if (typeof window !== "undefined") {
        window.addEventListener("online", this.onOnline);
        document.addEventListener("visibilitychange", this.onVisible);
      }
    }
    return () => {
      this.users -= 1;
      if (this.users === 0) {
        if (this.pollTimer) clearTimeout(this.pollTimer);
        if (typeof window !== "undefined") {
          window.removeEventListener("online", this.onOnline);
          document.removeEventListener("visibilitychange", this.onVisible);
        }
      }
    };
  }

  private onOnline = () => {
    this.retryMs = 5_000;
    void this.flush();
    void this.poll();
  };

  private onVisible = () => {
    if (document.visibilityState === "visible") {
      void this.poll(true);
      void this.flush();
    }
  };

  /** Re-read from the server now (after joining, a change to the group or "Try again"). */
  refresh(): Promise<void> {
    if (this.status === "gone" || this.status === "error") this.status = "loading";
    this.version = 0;
    this.errorMessage = null;
    this.pollAgain = this.polling !== null;
    return this.poll();
  }

  /** For tests. */
  __pendingOps() {
    return [...this.inFlight, ...this.pending];
  }
}

function defaults(type: EntityType): Record<string, unknown> {
  const base = { version: 0, deleted: false, updatedAt: Date.now(), updatedBy: null };
  switch (type) {
    case "place":
      return {
        ...base,
        destinationId: null,
        altName: null,
        note: null,
        sourceUrl: null,
        addedBy: currentUserId,
        provider: "manual",
        providerRef: null,
        lat: null,
        lng: null,
        coordinatesApproximate: false,
        address: null,
        openingHours: null,
        website: null,
        phone: null,
        priceRange: null,
        rating: null,
        reviewCount: null,
        wikidata: null,
        imageUrl: null,
        imageCredit: null,
        imageLicence: null,
        imageSourceUrl: null,
        factsSource: null,
        fetchedOn: null,
        statusNote: null,
        branches: [],
        visited: false,
      };
    case "stop":
      return {
        ...base,
        placeId: null,
        branchId: null,
        text: null,
        slot: null,
        time: null,
        notes: null,
        done: false,
        travel: null,
        position: 0,
      };
    case "day":
      return {
        ...base,
        date: null,
        destinationId: null,
        label: null,
        startPlaceId: null,
        ride: null,
        position: 0,
      };
    case "destination":
      return { ...base, city: null, lat: null, lng: null, osmRef: null, position: 0 };
    case "comment":
      return {
        ...base,
        stopId: null,
        placeId: null,
        userId: currentUserId ?? "me",
        createdAt: Date.now(),
      };
    case "checklist":
      return { ...base, ownerUserId: null, category: null, done: false, position: 0 };
    case "photo":
      return {
        ...base,
        placeId: null,
        width: null,
        height: null,
        size: 0,
        mime: "image/webp",
        uploadedBy: null,
      };
  }
}

// ---------- registry ----------

const stores = new Map<string, TripStore>();

/** The trip as its members have it, or as the view-only link `guestToken` shows it. */
export function getTripStore(tripId: string, guestToken: string | null = null): TripStore {
  const key = guestToken ? `${tripId}?${guestToken}` : tripId;
  let store = stores.get(key);
  if (!store) {
    store = new TripStore(tripId, guestToken);
    stores.set(key, store);
  }
  return store;
}

const SERVER_SNAPSHOT_CACHE = new Map<string, TripSnapshot>();

function serverSnapshot(tripId: string): TripSnapshot {
  let snapshot = SERVER_SNAPSHOT_CACHE.get(tripId);
  if (!snapshot) {
    snapshot = {
      tripId,
      loaded: false,
      version: 0,
      trip: null,
      myRole: null,
      canEdit: false,
      guest: false,
      members: [],
      viewLinkOn: false,
      prefs: EMPTY_PREFS,
      destinations: [],
      days: [],
      stops: [],
      places: [],
      photos: [],
      comments: [],
      checklist: [],
      status: "loading",
      pausedUntil: null,
      pendingCount: 0,
      lastSyncedAt: null,
      errorMessage: null,
    };
    SERVER_SNAPSHOT_CACHE.set(tripId, snapshot);
  }
  return snapshot;
}

export function useTripSnapshot(tripId: string, guestToken: string | null = null): TripSnapshot {
  const store = typeof window === "undefined" ? null : getTripStore(tripId, guestToken);
  return useSyncExternalStore(
    store ? store.subscribe : () => () => {},
    store ? store.getSnapshot : () => serverSnapshot(tripId),
    () => serverSnapshot(tripId),
  );
}

/**
 * The id of the last person signed in here. It outlives signing out, so that when someone else
 * signs in, anything a second tab or a slow download put back is cleared too.
 */
export const LAST_USER_KEY = "wayfare:last-user";

/** Trips or passport details are still on this device (its session ended without signing out). */
export function hasDeviceCopies(): boolean {
  try {
    return Object.keys(window.localStorage).some((key) =>
      /^wayfare:(trip|arrival-cards|traveller-details):/.test(key),
    );
  } catch {
    return false;
  }
}

/** The trips a guest can open again on this device, by the title in the copy it kept. */
export function guestTrips(): { tripId: string; title: string }[] {
  return Object.entries(guestLinks()).flatMap(([tripId, token]) => {
    const title = getTripStore(tripId, token).getSnapshot().trip?.title;
    return title ? [{ tripId, title }] : [];
  });
}

/** What a guest starred and changed on this device, to take along when they join the group. */
export function guestPrefs(tripId: string): Partial<MyTripPrefs> {
  const token = guestLink(tripId);
  return token ? changedPrefs(getTripStore(tripId, token).getSnapshot().prefs) : {};
}

function changedPrefs({ starred, walkLimitKm }: MyTripPrefs): Partial<MyTripPrefs> {
  return {
    ...(starred.length > 0 ? { starred } : {}),
    ...(walkLimitKm !== EMPTY_PREFS.walkLimitKm ? { walkLimitKm } : {}),
  };
}

function savedPrefs(key: string): MyTripPrefs | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? "null") as Persisted | null;
    return saved?.prefs ?? null;
  } catch {
    return null;
  }
}

/** Adds that to what the person has as a member, perhaps from being in the group before. */
export async function bringGuestPrefs(tripId: string, prefs: Partial<MyTripPrefs>) {
  if (Object.keys(prefs).length === 0) return;
  const store = getTripStore(tripId);
  await store.refresh();
  const mine = store.getSnapshot();
  if (!mine.loaded) return;
  const starred = [...new Set([...mine.prefs.starred, ...(prefs.starred ?? [])])];
  await store.setPrefs({ ...prefs, starred });
}

/** Asks once whether the trips a guest can open are still shared; a closed one's copy goes. */
export async function checkGuestTrips() {
  await Promise.all(
    guestTrips().map(({ tripId }) => getTripStore(tripId, guestLink(tripId)).poll()),
  );
}

/**
 * Asks about trips kept on this device that aren't among the person's trips (anymore), so that
 * the copy of one they were removed from goes without them opening it again. The server is asked
 * because a trip they have only just made or joined can be missing from the list too.
 */
export async function checkCopiesOutside(tripIds: string[]) {
  const listed = new Set(tripIds);
  const kept = Object.keys(window.localStorage)
    .filter((key) => key.startsWith(STORAGE_PREFIX))
    .map((key) => key.slice(STORAGE_PREFIX.length));
  for (const id of kept) if (!listed.has(id)) await getTripStore(id).poll();
}

/** Forget a trip a guest looked at: its copy, stars and walking limit on this device. */
export function clearGuestCopy(tripId: string) {
  for (const key of stores.keys()) if (key.startsWith(`${tripId}?`)) stores.delete(key);
  removeCopy(GUEST_STORAGE_PREFIX + tripId);
}

/** Forget a trip this person left or deleted, so it doesn't open offline afterwards. */
export function clearMemberCopy(tripId: string) {
  stores.delete(tripId);
  removeCopy(STORAGE_PREFIX + tripId);
}

function removeCopy(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Storage blocked: nothing was kept.
  }
}

/** Forget every trip copy on this device (signing out, so the next person can't see them). */
export function clearTripCopies() {
  stores.clear();
  if (typeof window === "undefined") return;
  for (let i = window.localStorage.length - 1; i >= 0; i--) {
    const key = window.localStorage.key(i);
    if (key?.startsWith("wayfare:") && key !== LAST_USER_KEY && key !== THEME_KEY)
      window.localStorage.removeItem(key);
  }
  forgetAllGuestLinks();
  forgetAllCardFiles();
  forgetSaved();
}

export function __resetStoresForTests() {
  stores.clear();
}
