import { createFileRoute, Link, useHydrated } from "@tanstack/react-router";
import { ChevronRight, CloudOff, FileUp, Plus, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { RequireSignIn } from "@/components/RequireSignIn";
import { GuestTrips } from "@/components/share/GuestTrips";
import { ThemeButton } from "@/components/ThemeSwitch";
import { Faces } from "@/components/trip/Faces";
import { UserAvatar } from "@/components/UserAvatar";
import { Skeleton } from "@/components/ui/skeleton";
import { useTrips, type Me, type TripSummary } from "@/lib/api-client";
import { groupLine } from "@/lib/members";
import {
  ROLE_LABELS,
  daysUntil,
  flagEmoji,
  formatDateRange,
  groupTrips,
  isMine,
  isTripTab,
  todayIso,
  type TripTab,
} from "@/lib/trips";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { tab?: TripTab } =>
    isTripTab(search["tab"]) && search["tab"] !== "upcoming" ? { tab: search["tab"] } : {},
  head: () => ({ meta: [{ title: "Your trips · Wayfare" }] }),
  component: () => <RequireSignIn>{(me) => <Trips me={me} />}</RequireSignIn>,
});

const TAB_LABELS: Record<TripTab, string> = {
  upcoming: "Upcoming",
  shared: "Shared",
  past: "Past",
};

const EMPTY: Record<TripTab, { title: string; body: string }> = {
  upcoming: {
    title: "No trips yet",
    body: "Start one for any country. You can plan it alone, or invite friends to plan it with you.",
  },
  shared: {
    title: "Nothing shared with you yet",
    body: "When a friend sends you a Wayfare trip link, open it and join, and the trip shows up here.",
  },
  past: { title: "No past trips", body: "Trips move here after their last day." },
};

const TRIPS_CACHE = "wayfare:trips";

/** The last trip list this device saw, kept for opening the app offline. Per user. */
function readCachedTrips(userId: string): TripSummary[] | null {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(TRIPS_CACHE) ?? "null") as {
      userId?: unknown;
      trips?: unknown;
    } | null;
    return parsed?.userId === userId && Array.isArray(parsed.trips)
      ? (parsed.trips as TripSummary[])
      : null;
  } catch {
    return null;
  }
}

function writeCachedTrips(userId: string, trips: TripSummary[]) {
  try {
    window.localStorage.setItem(TRIPS_CACHE, JSON.stringify({ userId, trips }));
  } catch {
    // Storage full or blocked: the list just won't be there offline.
  }
}

function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function Trips({ me }: { me: Me }) {
  const hydrated = useHydrated();
  const { tab = "upcoming" } = Route.useSearch();
  const trips = useTrips(true);
  const [cached, setCached] = useState<TripSummary[] | null>(null);
  useEffect(() => {
    if (trips.data) writeCachedTrips(me.user.id, trips.data);
    else if (trips.isError) setCached(readCachedTrips(me.user.id));
  }, [trips.data, trips.isError, me.user.id]);
  const list = trips.data ?? (trips.isError ? cached : null);
  const today = todayIso();
  const groups = groupTrips(list ?? [], today);
  const shown = groups[tab];
  const empty = list && shown.length === 0 && (
    <div className="rounded-2xl border border-dashed border-border px-6 py-10 text-center">
      <p className="font-display text-xl font-semibold">{EMPTY[tab].title}</p>
      <p className="mx-auto mt-2 max-w-xs text-sm text-muted-foreground">{EMPTY[tab].body}</p>
    </div>
  );

  return (
    <div className="px-5 pt-[calc(1.25rem+var(--safe-top))]">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            {hydrated ? greeting(new Date().getHours()) : "Hello"}, {me.user.name.split(" ")[0]}
          </p>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Your trips</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <ThemeButton />
          <Link to="/account" aria-label="Account">
            <UserAvatar name={me.user.name} url={me.user.avatarUrl} className="size-10" />
          </Link>
        </div>
      </header>

      <nav
        aria-label="Trip lists"
        className="no-scrollbar -mx-5 mt-5 flex gap-2 overflow-x-auto px-5"
      >
        {(Object.keys(TAB_LABELS) as TripTab[]).map((key) => (
          <Link
            key={key}
            to="/"
            search={key === "upcoming" ? {} : { tab: key }}
            replace
            aria-current={tab === key ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors",
              tab === key
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground",
            )}
          >
            {TAB_LABELS[key]}
            {list && <span className="ml-1.5 opacity-70">{groups[key].length}</span>}
          </Link>
        ))}
      </nav>

      <section className="mt-5 space-y-4" aria-live="polite">
        {trips.isPending && (
          <>
            <Skeleton className="h-52 w-full rounded-2xl" />
            <Skeleton className="h-52 w-full rounded-2xl" />
          </>
        )}
        {trips.isError && list && (
          <div className="flex items-start gap-3 rounded-2xl bg-secondary p-4 text-sm">
            <CloudOff className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p className="flex-1">
              You seem to be offline. This is the list saved on this device; trips you&apos;ve
              opened here before still work.
            </p>
            <button
              type="button"
              className="min-h-11 shrink-0 font-semibold text-primary"
              onClick={() => void trips.refetch()}
            >
              Retry
            </button>
          </div>
        )}
        {trips.isError && !list && (
          <div className="rounded-2xl border border-border bg-card p-5 text-center">
            <p className="font-semibold">Couldn&apos;t load your trips</p>
            <button
              className="mt-3 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              onClick={() => void trips.refetch()}
            >
              Try again
            </button>
          </div>
        )}
        {tab !== "shared" && empty}
        {shown.map((trip) => (
          <TripCard key={trip.id} trip={trip} today={today} myUserId={me.user.id} />
        ))}
        {tab === "shared" && <GuestTrips otherwise={empty} />}
        {list && (
          <Link
            to="/import"
            className="flex min-h-14 items-center gap-3 rounded-2xl border border-dashed border-border px-4 py-3"
          >
            <FileUp className="size-5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Import from the Saigon app</span>
              <span className="block text-xs text-muted-foreground">
                Bring a Saigon travel companion backup into Wayfare
              </span>
            </span>
            <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
          </Link>
        )}
      </section>

      <Link
        to="/trips/new"
        className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom)+var(--floor))] right-[calc(var(--bar-right)+max(1.25rem,var(--page-width)/2-17rem))] z-40 flex h-12 items-center gap-2 rounded-full bg-clay px-5 font-semibold text-clay-foreground shadow-lg"
      >
        <Plus className="size-5" aria-hidden /> New trip
      </Link>
    </div>
  );
}

const COVERS = [
  "from-[#d98b4f] via-[#8f3f22] to-[#3b2a22]",
  "from-[#e9a9b8] via-[#b5506f] to-[#3d2a44]",
  "from-[#9cc6d8] via-[#3f6f93] to-[#22344a]",
  "from-[#a8c99a] via-[#4f7a4a] to-[#1f3326] dark:via-[#6f9a68] dark:to-[#3c3c3c]",
];

function coverFor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return COVERS[Math.abs(hash) % COVERS.length]!;
}

function TripCard({
  trip,
  today,
  myUserId,
}: {
  trip: TripSummary;
  today: string;
  myUserId: string;
}) {
  const countdown = daysUntil(trip.startDate, today);
  const group = trip.memberCount > 1 && trip.members?.length ? trip.members : null;
  return (
    <Link
      to="/trips/$tripId"
      params={{ tripId: trip.id }}
      className="block rounded-2xl border border-border bg-card p-3 shadow-card transition-shadow hover:shadow-lg"
    >
      <div className={cn("relative h-24 rounded-xl bg-gradient-to-br", coverFor(trip.id))}>
        <span className="absolute bottom-2 left-3 text-2xl" aria-hidden>
          {trip.countries.map(flagEmoji).join(" ")}
        </span>
        {countdown !== null && (
          <span className="absolute right-2 top-2 rounded-full bg-card/90 px-2.5 py-1 text-xs font-bold">
            {countdown === 1 ? "Tomorrow" : `In ${countdown} days`}
          </span>
        )}
      </div>
      <div className="mt-3 flex items-start justify-between gap-2 px-1">
        <h2 className="font-display text-lg font-semibold leading-tight">{trip.title}</h2>
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-0.5 text-[0.7rem] font-bold",
            trip.role === "owner" && "bg-accent text-accent-foreground",
            trip.role === "editor" && "bg-clay-soft text-clay",
            trip.role === "viewer" && "bg-muted text-muted-foreground",
          )}
        >
          {ROLE_LABELS[trip.role]}
        </span>
      </div>
      <p className="px-1 text-sm text-muted-foreground">
        {formatDateRange(trip.startDate, trip.endDate)}
      </p>
      <p className="mt-2 flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        {group ? (
          <Faces people={group} small />
        ) : (
          <Users className="size-3.5 shrink-0" aria-hidden />
        )}
        <span className="min-w-0">
          {group
            ? groupLine(group, myUserId, trip.memberCount)
            : trip.memberCount === 1
              ? "Just you"
              : `${trip.memberCount} travellers`}
          {!isMine(trip) && trip.ownerName && <> · Shared by {trip.ownerName}</>}
        </span>
      </p>
    </Link>
  );
}
