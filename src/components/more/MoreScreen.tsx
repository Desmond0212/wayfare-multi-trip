/** The trip's "More" tab: sharing, lists, settings, preferences, export, and about. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ChevronRight,
  Copy,
  Download,
  ListChecks,
  Settings,
  TicketCheck,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ExternalLink } from "@/components/ExternalLink";
import { ConfirmButton, dangerButton, secondaryButton, Section } from "@/components/more/ui";
import { LeaveButton } from "@/components/share/SharePanel";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { useTrip } from "@/components/trip/TripContext";
import { copyTrip, deleteTrip, storageUsage } from "@/lib/api-client";
import { mainAdmin, nextMainAdmin } from "@/lib/members";
import { clearMemberCopy, type TripSnapshot } from "@/lib/trip-store";
import { cn } from "@/lib/utils";

const DEFAULT_LIMIT_BYTES = 500 * 1024 * 1024;

/** Everything about the trip that everyone on it can see, as one JSON document. */
function tripExport(trip: TripSnapshot, exportedAt = new Date()) {
  return {
    app: "wayfare",
    kind: "trip-export",
    schemaVersion: 1,
    exportedAt: exportedAt.toISOString(),
    trip: trip.trip,
    destinations: trip.destinations,
    days: trip.days,
    stops: trip.stops,
    places: trip.places,
    checklist: trip.checklist.filter((item) => item.ownerUserId === null),
  };
}

function fileName(title: string) {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "trip";
  return `wayfare-${slug}.json`;
}

function megabytes(bytes: number) {
  const mb = bytes / (1024 * 1024);
  return mb < 10 ? mb.toFixed(1) : Math.round(mb).toString();
}

export function MoreScreen() {
  const { tripId, trip, actions, me } = useTrip();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isMain = mainAdmin(trip.members)?.userId === me.user.id;
  const successor = isMain ? nextMainAdmin(trip.members)?.name : undefined;
  const title = trip.trip?.title ?? "Trip";
  const [copying, setCopying] = useState(false);

  return (
    <div className="mx-auto max-w-5xl px-5 pt-[calc(1.25rem+var(--safe-top))]">
      <h1 className="font-display text-3xl font-semibold tracking-tight">More</h1>
      <p className="mt-1 truncate text-sm text-muted-foreground">{title}</p>

      <div className="fold-split mt-5 grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <nav
            aria-label="Trip tools"
            className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card"
          >
            <MenuLink
              to="/trips/$tripId/share"
              tripId={tripId}
              icon={Users}
              label="Share"
              hint={`${trip.members.length} ${trip.members.length === 1 ? "person" : "people"}`}
            />
            <MenuLink
              to="/trips/$tripId/checklist"
              tripId={tripId}
              icon={ListChecks}
              label="Checklist"
              hint="What to bring, and to-dos"
            />
            <MenuLink
              to="/trips/$tripId/arrival"
              tripId={tripId}
              icon={TicketCheck}
              label="Arrival cards"
              hint="Official forms, how to fill them in, and your QR codes"
            />
            <MenuLink
              to="/trips/$tripId/settings"
              tripId={tripId}
              icon={Settings}
              label="Trip settings"
              hint={trip.canEdit ? "Name, dates, places, days" : "View details"}
            />
          </nav>

          <WalkLimit value={trip.prefs.walkLimitKm} onChange={(km) => actions.setWalkLimit(km)} />

          <ThemeSwitch />

          <Section
            title="Keep a copy"
            description="Download the trip as a file, or copy it into a new trip that only you own."
          >
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => {
                  const blob = new Blob([JSON.stringify(tripExport(trip), null, 2)], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = fileName(title);
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                <Download className="size-4" aria-hidden /> Export JSON
              </button>
              <button
                type="button"
                className={secondaryButton}
                disabled={copying}
                onClick={async () => {
                  setCopying(true);
                  try {
                    const { id } = await copyTrip(tripId);
                    await queryClient.invalidateQueries({ queryKey: ["trips"] });
                    toast.success("Copied to your trips");
                    await navigate({ to: "/trips/$tripId", params: { tripId: id } });
                  } catch {
                    toast.error("Couldn't copy the trip. Check your connection and try again.");
                  } finally {
                    setCopying(false);
                  }
                }}
              >
                <Copy className="size-4" aria-hidden /> {copying ? "Copying…" : "Copy to my trips"}
              </button>
            </div>
          </Section>
        </div>

        <div className="min-w-0 space-y-4">
          <About />
          {(!isMain || successor) && (
            <Section title="Leave trip">
              <p className="text-sm text-muted-foreground">
                The trip stays for everyone else. Your personal list for it goes with you.
              </p>
              <LeaveButton tripId={tripId} {...(successor ? { successor } : {})} />
            </Section>
          )}
          {isMain && (
            <Section title="Delete trip">
              <p className="text-sm text-muted-foreground">
                Deletes the trip for everyone on it, with its places, days, photos and lists.{" "}
                {successor
                  ? "To keep it going without you, leave it instead."
                  : trip.members.length > 1 &&
                    "To keep it going without you, make someone an admin under Share, then leave."}
              </p>
              <ConfirmButton
                className={cn(dangerButton, "mt-4 w-full")}
                title={`Delete “${title}”?`}
                description="This removes it for everyone, and can't be undone."
                confirmLabel="Delete trip"
                onConfirm={async () => {
                  try {
                    await deleteTrip(tripId);
                  } catch {
                    toast.error("Couldn't delete the trip. Check your connection and try again.");
                    return;
                  }
                  await queryClient.invalidateQueries({ queryKey: ["trips"] });
                  toast.success("Trip deleted");
                  await navigate({ to: "/" });
                  clearMemberCopy(tripId);
                }}
              >
                <Trash2 className="size-4" aria-hidden /> Delete trip
              </ConfirmButton>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}

function MenuLink({
  to,
  tripId,
  icon: Icon,
  label,
  hint,
}: {
  to:
    | "/trips/$tripId/share"
    | "/trips/$tripId/checklist"
    | "/trips/$tripId/arrival"
    | "/trips/$tripId/settings";
  tripId: string;
  icon: LucideIcon;
  label: string;
  hint: string;
}) {
  return (
    <Link
      to={to}
      params={{ tripId }}
      className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-secondary"
    >
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        <span className="block truncate text-xs text-muted-foreground">{hint}</span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export function WalkLimit({ value, onChange }: { value: number; onChange: (km: number) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onChange(draft), 400);
    return () => clearTimeout(timer);
  }, [draft, value, onChange]);

  return (
    <Section
      title="Walking limit"
      description="Further than this, the plan suggests a ride instead of walking. Only for you."
    >
      <div className="flex items-center gap-3">
        <label htmlFor="walk-limit" className="sr-only">
          Walking limit in kilometres
        </label>
        <input
          id="walk-limit"
          type="range"
          min={0.3}
          max={5}
          step={0.1}
          value={draft}
          onChange={(e) => setDraft(Math.round(Number(e.target.value) * 10) / 10)}
          className="h-11 min-w-0 flex-1 accent-primary"
        />
        <output htmlFor="walk-limit" className="w-16 shrink-0 text-right font-semibold">
          {draft.toFixed(1)} km
        </output>
      </div>
    </Section>
  );
}

/** `storage` is how full the site's photo storage is, which only signed-in people can ask. */
export function About({ storage = true }: { storage?: boolean }) {
  const usage = useQuery({
    queryKey: ["usage"],
    queryFn: storageUsage,
    staleTime: 60_000,
    enabled: storage,
  });
  const limit = usage.data?.limitBytes ?? DEFAULT_LIMIT_BYTES;
  const used = usage.data?.photos?.bytes ?? 0;

  return (
    <Section title="About">
      {storage && (
        <>
          <h3 className="text-sm font-semibold">Photo storage</h3>
          <p className="mt-1 text-sm text-muted-foreground" aria-live="polite">
            {usage.isPending
              ? "Checking…"
              : usage.isError
                ? "Couldn't check right now."
                : usage.data.photos === null
                  ? "Photo uploads aren't switched on for this site."
                  : `${megabytes(used)} MB of ${megabytes(limit)} MB used · ${usage.data.photos.count} photo${usage.data.photos.count === 1 ? "" : "s"}`}
          </p>
        </>
      )}
      {usage.data?.photos && (
        <div
          className="mt-2 h-2 overflow-hidden rounded-full bg-secondary"
          role="meter"
          aria-label="Photo storage used"
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={used}
        >
          <div
            className="h-full rounded-full bg-primary"
            style={{ width: `${Math.min(100, (used / limit) * 100)}%` }}
          />
        </div>
      )}

      <h3 className={cn("text-sm font-semibold", storage && "mt-4")}>Data sources</h3>
      <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
        <li>
          Maps and place details ©{" "}
          <ExternalLink href="https://www.openstreetmap.org/copyright" variant="plain">
            OpenStreetMap contributors
          </ExternalLink>
        </li>
        <li>
          Place photos from{" "}
          <ExternalLink href="https://commons.wikimedia.org/" variant="plain">
            Wikimedia Commons
          </ExternalLink>
          , credited on each photo
        </li>
        <li>
          Exchange rates by{" "}
          <ExternalLink href="https://www.exchangerate-api.com" variant="plain">
            Exchange Rate API
          </ExternalLink>
        </li>
        <li>
          Walking and driving routes by{" "}
          <ExternalLink href="https://routing.openstreetmap.de/about.html" variant="plain">
            FOSSGIS and OSRM
          </ExternalLink>
        </li>
        <li>
          Weather, seasons, trains and buses:{" "}
          <Link
            to="/sources"
            className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4"
          >
            see every source
          </Link>
        </li>
      </ul>
    </Section>
  );
}
