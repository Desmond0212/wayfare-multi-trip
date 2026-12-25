/**
 * The visa or travel permit to get before the trip: when to apply, the government's own page,
 * and the person's own "done". Shown on a country's page and, shorter, on the trip's home.
 */
import { Link } from "@tanstack/react-router";
import { Check, PlaneTakeoff, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { toast } from "sonner";
import { ExternalLink } from "@/components/ExternalLink";
import { Section } from "@/components/more/ui";
import { useTrip } from "@/components/trip/TripContext";
import { tripArrivals, type Stay } from "@/lib/arrival-cards";
import { countryName, flagEmoji } from "@/lib/countries";
import { PERMITS } from "@/lib/permit-data";
import {
  applyWhen,
  permitStatus,
  type Permit,
  type PermitStatus,
  type PermitTiming,
} from "@/lib/permits";
import { useTravellers } from "@/lib/travellers";
import { cn } from "@/lib/utils";

/** Ticks and unticks the person's own checklist line for a permit. */
function usePermitActions({ task, items }: PermitStatus) {
  const { actions } = useTrip();
  const add = (done: boolean) =>
    actions.addChecklistItem(task, { personal: true, category: "Documents", done });
  return {
    addToChecklist() {
      add(false);
      toast.success("Added to your own checklist");
    },
    markDone() {
      const line = items[0];
      if (line) actions.updateChecklistItem(line.id, { done: true });
      const id = line?.id ?? add(true);
      toast.success(`${task}: done`, {
        action: {
          label: "Undo",
          // Back to how it was: a line that wasn't there before goes again.
          onClick: () =>
            line
              ? actions.updateChecklistItem(id, { done: false })
              : actions.removeChecklistItem(id),
        },
      });
    },
    markNotDone() {
      for (const item of items)
        if (item.done) actions.updateChecklistItem(item.id, { done: false });
    },
  };
}

/** True for the second press of a double tap, which would land on whatever took its place. */
function isDoubleTap(lastPress: RefObject<number>): boolean {
  const now = Date.now();
  const again = now - lastPress.current < 600;
  if (!again) lastPress.current = now;
  return again;
}

/** The button to the government's page. Quiet while there's nothing to send there yet. */
function ApplyLink({
  permit,
  timing,
  className,
  children,
}: {
  permit: Permit;
  timing: PermitTiming;
  className?: string;
  /** Heard after the button's words: which country, where the screen shows several. */
  children?: ReactNode;
}) {
  const wait = timing.state === "early" || timing.state === "closed";
  const there = timing.state === "late" ? permit.onArrival : undefined;
  return (
    <ExternalLink
      href={there?.url ?? permit.url}
      {...(!wait && { variant: "solid" as const })}
      className={cn("w-full", className)}
    >
      {wait
        ? "See the official page"
        : (there?.button ?? permit.button ?? `Apply for ${permit.name}`)}
      {children}
    </ExternalLink>
  );
}

/** On a country's page, above its arrival card. */
export function PermitCard({
  permit,
  stays,
  status,
  today,
}: {
  permit: Permit;
  stays: Stay[];
  status: PermitStatus;
  today: string;
}) {
  const { done, timing } = status;
  const { addToChecklist, markDone, markNotDone } = usePermitActions(status);
  const lastPress = useRef(0);
  const doneButton = useRef<HTMLButtonElement>(null);
  const facts = [
    ["Who", permit.who],
    ["When", permit.when],
    ["Cost", permit.cost],
    ["You get", permit.youGet],
  ] as const;
  return (
    <Section title={`Before you go: ${permit.label}${visitNumber(status)}`}>
      {done ? (
        <p className="flex items-center gap-2 rounded-xl bg-accent p-3 text-sm font-semibold text-accent-foreground">
          <Check className="size-4 shrink-0" aria-hidden /> You marked this as done
        </p>
      ) : (
        timing.state !== "past" && (
          <p className="rounded-xl bg-clay-soft p-3 text-sm font-semibold text-clay">
            {applyWhen(permit, timing, today)}
          </p>
        )
      )}
      {permit.twice && stays.length > 1 && (
        <p className="mt-3 text-sm font-semibold">{permit.twice}</p>
      )}
      <dl className="mt-3 space-y-2 text-sm">
        {facts.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-4 text-sm font-semibold">Have ready</h3>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
        {permit.prepare.map((thing) => (
          <li key={thing}>{thing}</li>
        ))}
      </ul>
      <div className="mt-4 space-y-2">
        <ApplyLink permit={permit} timing={timing} />
        {permit.note && <p className="text-sm">{permit.note}</p>}
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>
            Opens{" "}
            <span className="font-semibold text-foreground">
              {new URL(permit.url).hostname.replace(/^www\./, "")}
            </span>
            ,{" "}
            {permit.runBy
              ? `run for the government by ${permit.runBy}`
              : "the government's own site"}
            . Sites that aren't linked here may charge you extra.
          </span>
        </p>
        {permit.links?.map((link) => (
          <ExternalLink key={link.url} href={link.url} className="w-full">
            {link.name}
          </ExternalLink>
        ))}
        {permit.app && (
          <div>
            <p className="pt-1 text-sm">
              The official app: <span className="font-semibold">{permit.app.name}</span>
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <ExternalLink href={permit.app.ios} className="w-full">
                iPhone app
              </ExternalLink>
              <ExternalLink href={permit.app.android} className="w-full">
                Android app
              </ExternalLink>
            </div>
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5">
        <button
          ref={doneButton}
          type="button"
          onClick={() => {
            if (isDoubleTap(lastPress)) return;
            if (done) markNotDone();
            else markDone();
          }}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"
        >
          {done ? "Not done yet" : "Mark as done"}
        </button>
        {status.items.length === 0 && (
          <button
            type="button"
            onClick={() => {
              addToChecklist();
              // This button goes, so the keyboard's place moves to its neighbour.
              doneButton.current?.focus({ preventScroll: true });
            }}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"
          >
            Add to my checklist
          </button>
        )}
      </div>
    </Section>
  );
}

/** On the trip's home: what's still to apply for, soonest first. Nothing when all is done. */
export function PermitReminders({ today }: { today: string }) {
  const { trip, me } = useTrip();
  const { people } = useTravellers(me.user.id);
  const arrivals = useMemo(
    () => tripArrivals(trip.trip, trip.destinations, trip.days),
    [trip.trip, trip.destinations, trip.days],
  );
  const lastPress = useRef(0);
  /** The list's title, or the line that takes its place. */
  const place = useRef<HTMLElement>(null);
  const [ticked, setTicked] = useState(0);

  // The rules are for Malaysian passports. Someone who has said theirs is another isn't nagged.
  const otherPassport =
    people.length > 0 && people.every((p) => p.nationality && p.nationality !== "MY");
  const due = otherPassport
    ? []
    : arrivals
        .flatMap(({ countryCode, stays }) => {
          const permit = PERMITS[countryCode];
          if (!permit) return [];
          const status = permitStatus(permit, stays, today, trip.trip, trip.checklist, me.user.id);
          if (status.done || status.timing.state === "past") return [];
          return [{ permit, stays, status }];
        })
        .sort((a, b) => applyBy(a.status).localeCompare(applyBy(b.status)));

  // The pressed button is gone, so keyboards and screen readers carry on from the list's title.
  useEffect(() => {
    if (ticked) place.current?.focus({ preventScroll: true });
  }, [ticked]);

  if (due.length === 0)
    return ticked ? (
      <p ref={place as RefObject<HTMLParagraphElement>} tabIndex={-1} className="sr-only">
        Every visa and permit is marked as done.
      </p>
    ) : null;
  return (
    <section
      className="rounded-2xl border border-clay/30 bg-clay-soft p-4 shadow-card"
      aria-labelledby="before-you-go"
    >
      <h2
        id="before-you-go"
        ref={place as RefObject<HTMLHeadingElement>}
        tabIndex={-1}
        className="flex items-center gap-2 font-display text-lg font-semibold text-clay outline-none"
      >
        <PlaneTakeoff className="size-4" aria-hidden /> Before you go
      </h2>
      <ul className="mt-2 space-y-4">
        {due.map(({ permit, stays, status }) => (
          <li key={permit.countryCode}>
            <Reminder
              permit={permit}
              stays={stays}
              status={status}
              today={today}
              onPress={() => {
                if (isDoubleTap(lastPress)) return false;
                setTicked((n) => n + 1);
                return true;
              }}
            />
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">
        For Malaysian passports. Each person who needs one gets their own.
      </p>
    </section>
  );
}

const applyBy = ({ timing }: PermitStatus) => ("by" in timing ? timing.by : "9999");
const visitNumber = ({ entry }: PermitStatus) => (entry > 1 ? ` (visit ${entry})` : "");

function Reminder({
  permit,
  stays,
  status,
  today,
  onPress,
}: {
  permit: Permit;
  stays: Stay[];
  status: PermitStatus;
  today: string;
  /** False when the press should be ignored. */
  onPress: () => boolean;
}) {
  const { tripId } = useTrip();
  const { timing, task } = status;
  const { markDone } = usePermitActions(status);
  const country = countryName(permit.countryCode);
  const forCountry = <span className="sr-only"> for {country}</span>;
  // The note is about the application behind the button, so it goes when the button isn't that.
  const applying = timing.state === "open" || timing.state === "no-date" || timing.state === "late";
  return (
    <>
      <p className="text-sm">
        <span className="block font-semibold">
          <span aria-hidden>{flagEmoji(permit.countryCode)} </span>
          {country}: {permit.label}
          {visitNumber(status)}
        </span>
        <span className="block text-clay">{applyWhen(permit, timing, today)}</span>
        {permit.twice && stays.length > 1 && <span className="block">{permit.twice}</span>}
      </p>
      <ApplyLink permit={permit} timing={timing} className="mt-2">
        {forCountry}
      </ApplyLink>
      {permit.note && applying && <p className="mt-2 text-sm">{permit.note}</p>}
      <div className="flex flex-wrap gap-x-4">
        <Link
          to="/trips/$tripId/arrival"
          params={{ tripId }}
          search={{ country: permit.countryCode }}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary"
        >
          Details and who needs it
          {forCountry}
        </Link>
        <button
          type="button"
          onClick={() => {
            if (onPress()) markDone();
          }}
          aria-label={`Mark as done: ${task}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary"
        >
          Mark as done
        </button>
      </div>
    </>
  );
}
