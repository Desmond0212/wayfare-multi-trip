/**
 * Arrival cards: for each country of the trip, whether a card is needed and when, the official
 * link, the answers to prepare, a filled-in sample, and the finished cards.
 */
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Bell, Check, ChevronRight, Plus, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { MyAnswers, SampleAnswers } from "@/components/arrival/AnswerSheet";
import { PermitCard } from "@/components/arrival/PermitCard";
import { CardList, CardViewer, SaveCardDialog } from "@/components/arrival/SavedCards";
import { ExternalLink } from "@/components/ExternalLink";
import { inputClass, PageHeader, secondaryButton, Section } from "@/components/more/ui";
import { useTrip } from "@/components/trip/TripContext";
import { useIsWide } from "@/hooks/use-wide";
import { ARRIVAL_CHECKED, ARRIVAL_FORMS } from "@/lib/arrival-form-data";
import type { ArrivalForm } from "@/lib/arrival-forms";
import {
  cardsForVisit,
  cardTiming,
  currentVisit,
  tripArrivals,
  useArrivalCards,
  type CardTiming,
  type CountryArrivals,
} from "@/lib/arrival-cards";
import { longDate, todayIso } from "@/lib/calendar";
import { countryName, flagEmoji } from "@/lib/countries";
import type { ArrivalCard } from "@/lib/model";
import { PERMITS } from "@/lib/permit-data";
import { permitStatus } from "@/lib/permits";
import { keepScreenOffline } from "@/lib/pwa-register";
import { stayId, useTravellers, type TravellerBook } from "@/lib/travellers";
import { cn } from "@/lib/utils";

export interface ArrivalSearch {
  country?: string | undefined;
  view?: "sample" | undefined;
}

const formFor = (code: string): ArrivalForm | undefined => ARRIVAL_FORMS[code];

export function ArrivalScreen({
  search,
  onSearch,
}: {
  search: ArrivalSearch;
  onSearch: (next: ArrivalSearch, replace?: boolean) => void;
}) {
  const { tripId, trip, me } = useTrip();
  const wide = useIsWide();
  const today = todayIso();
  const arrivals = useMemo(
    () => tripArrivals(trip.trip, trip.destinations, trip.days),
    [trip.trip, trip.destinations, trip.days],
  );
  const cards = useArrivalCards(tripId);
  const saved = cards.data ?? [];
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const openCard = saved.find((c) => c.id === openCardId) ?? null;
  // Both live here, above the parts that change with the country, the sample and the screen's
  // width, so turning the phone never switches person or closes a half-filled form.
  const book = useTravellers(me.user.id);
  const [saveFor, setSaveFor] = useState<{ country: string; date: string | null } | null>(null);
  useEffect(() => keepScreenOffline(`/trips/${tripId}/arrival`), [tripId]);

  const country = search.country ?? (wide ? arrivals[0]?.countryCode : undefined);
  const choose = (code: string | undefined) => onSearch({ country: code }, wide);

  const list = (
    <div className="space-y-4">
      {saved.length > 0 && (
        <Section title="Saved cards">
          <CardList
            cards={saved}
            myUserId={me.user.id}
            onOpen={(card) => setOpenCardId(card.id)}
            withCountry
          />
        </Section>
      )}
      <nav
        aria-label="Countries on this trip"
        className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card"
      >
        {arrivals.length === 0 && (
          <p className="p-4 text-sm text-muted-foreground">
            Add a country to the trip in Trip settings, or pick one below.
          </p>
        )}
        {arrivals.map((arrival) => (
          <CountryRow
            key={arrival.countryCode}
            arrival={arrival}
            today={today}
            cards={saved.filter((c) => c.countryCode === arrival.countryCode)}
            myUserId={me.user.id}
            selected={wide && arrival.countryCode === country}
            onOpen={() => choose(arrival.countryCode)}
          />
        ))}
      </nav>
      <Section title="Another country">
        <label htmlFor="arrival-other" className="sr-only">
          Another country
        </label>
        <select
          id="arrival-other"
          className={inputClass}
          value={country && !arrivals.some((a) => a.countryCode === country) ? country : ""}
          onChange={(event) => event.target.value && choose(event.target.value)}
        >
          <option value="">Choose a country</option>
          {Object.keys(ARRIVAL_FORMS)
            .filter((code) => !arrivals.some((a) => a.countryCode === code))
            .sort((a, b) => countryName(a).localeCompare(countryName(b)))
            .map((code) => (
              <option key={code} value={code}>
                {countryName(code)}
              </option>
            ))}
        </select>
      </Section>
    </div>
  );

  const details = country && (
    <CountryDetails
      key={country}
      countryCode={country}
      arrival={arrivals.find((a) => a.countryCode === country)}
      today={today}
      sample={search.view === "sample"}
      onSample={(sample) => onSearch({ country, view: sample ? "sample" : undefined }, true)}
      cards={saved.filter((c) => c.countryCode === country)}
      onOpenCard={(card) => setOpenCardId(card.id)}
      onSaveCard={(date) => setSaveFor({ country, date })}
      book={book}
    />
  );

  const problem = cards.isError && !cards.data && (
    <p role="alert" className="mx-5 my-4 rounded-xl bg-muted p-3 text-sm">
      Your saved cards aren't on this device yet, and Wayfare can't be reached. They're safe:
      connect to see them.
    </p>
  );

  return (
    <div className="mx-auto max-w-5xl pb-6">
      {!wide && country ? (
        <div className="px-5 pt-[calc(1rem+var(--safe-top))]">
          <Link
            to="/trips/$tripId/arrival"
            params={{ tripId }}
            className="-ml-2 inline-flex min-h-11 items-center gap-1 px-2 text-sm font-medium text-muted-foreground"
          >
            <ArrowLeft className="size-4" aria-hidden /> Arrival cards
          </Link>
          {problem}
          {details}
        </div>
      ) : (
        <>
          <PageHeader
            title="Arrival cards"
            subtitle="The official form for each country, what to put in it, and your finished cards."
            back={{ tripId, label: "More" }}
          />
          {problem}
          {wide ? (
            <div className="fold-split mt-5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-6 px-5">
              {list}
              <div className="min-w-0">{details}</div>
            </div>
          ) : (
            <div className="mt-5 px-5">{list}</div>
          )}
        </>
      )}
      <CardViewer
        tripId={tripId}
        card={openCard}
        myUserId={me.user.id}
        members={trip.members}
        onClose={() => setOpenCardId(null)}
      />
      {saveFor && (
        <SaveCardDialog
          open
          onOpenChange={(open) => !open && setSaveFor(null)}
          tripId={tripId}
          countryCode={saveFor.country}
          // Never the passport name: what's typed for the forms doesn't leave this device.
          traveller={book.people.length > 1 ? "" : me.user.name}
          arrivalDate={saveFor.date}
        />
      )}
    </div>
  );
}

// ---------- the list of countries ----------

function rowStatus(
  form: ArrivalForm | undefined,
  timing: CardTiming,
  saved: number,
  /** What still has to be got before the trip ("K-ETA needed"). */
  permitNeeded: string | null,
): { text: string; tone: "now" | "done" | "quiet" } {
  if (saved) return { text: saved === 1 ? "Card saved" : `${saved} cards saved`, tone: "done" };
  if (!form) return { text: "Not checked yet", tone: "quiet" };
  if (form.need === "none") return { text: "No card needed", tone: "quiet" };
  if (timing.state === "past") return { text: "Already visited", tone: "quiet" };
  if (form.need === "permit")
    return permitNeeded
      ? { text: permitNeeded, tone: "now" }
      : { text: `${PERMITS[form.countryCode]?.label ?? "Permit"} done`, tone: "done" };
  if (form.need === "paper") return { text: "Paper form on arrival", tone: "quiet" };
  // "Opens ..." would read as the visa, which can be applied for long before the airport's form.
  const airportForm = PERMITS[form.countryCode]?.onArrival && form.status;
  if (timing.state === "early" && !airportForm)
    return { text: `Opens ${longDate(timing.opens)}`, tone: "quiet" };
  if (form.need === "optional") return { text: form.status ?? "Optional", tone: "quiet" };
  if (timing.state === "no-date") return { text: "Needed", tone: "now" };
  return { text: timing.opens ? "Open now" : "Needed before you go", tone: "now" };
}

function CountryRow({
  arrival,
  today,
  cards,
  myUserId,
  selected,
  onOpen,
}: {
  arrival: CountryArrivals;
  today: string;
  cards: ArrivalCard[];
  myUserId: string;
  selected: boolean;
  onOpen: () => void;
}) {
  const { trip } = useTrip();
  const { stays } = arrival;
  const form = formFor(arrival.countryCode);
  const timing = cardTiming(stays, form?.opensDaysBefore ?? null, today);
  const done = cardsForVisit(cards, myUserId, stays, today).length;
  const permit = PERMITS[arrival.countryCode];
  const mine = permit && permitStatus(permit, stays, today, trip.trip, trip.checklist, myUserId);
  const permitNeeded =
    mine && !mine.done && mine.timing.state !== "past"
      ? permit.onArrival
        ? `${permit.label}: before you go or on arrival`
        : `${permit.label} needed`
      : null;
  // A country no day was ever given to has no visit to be over, but the trip is.
  const over = !done && !stays.length && Boolean(trip.trip?.endDate && trip.trip.endDate < today);
  const status = over
    ? ({ text: "Trip is over", tone: "quiet" } as const)
    : rowStatus(form, timing, done, permitNeeded);
  const others = cards.filter((c) => c.userId !== myUserId).length;
  const next = stays.find((s) => s.arrive >= today) ?? stays.at(-1);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={selected || undefined}
      className={cn(
        "flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-secondary",
        // Two narrow panes: the label goes under the name instead of over it.
        "tight:flex-wrap tight:gap-y-1.5",
        selected && "bg-secondary",
      )}
    >
      <span className="text-2xl" aria-hidden>
        {flagEmoji(arrival.countryCode)}
      </span>
      <span className="min-w-0 flex-1 tight:basis-[calc(100%-5rem)]">
        <span className="block font-semibold">{countryName(arrival.countryCode)}</span>
        {next && (
          <span className="block truncate text-xs text-muted-foreground">
            Arriving {longDate(next.arrive)}
          </span>
        )}
        {permitNeeded && status.text !== permitNeeded && (
          <span className="block text-xs font-semibold text-clay">{permitNeeded}</span>
        )}
        {others > 0 && (
          <span className="block truncate text-xs text-muted-foreground">
            {others} shared with you
          </span>
        )}
      </span>
      <span
        className={cn(
          "inline-flex max-w-[45%] items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold",
          "tight:order-last tight:ml-9 tight:max-w-full",
          status.tone === "now" && "bg-clay-soft text-clay",
          status.tone === "done" && "bg-accent text-accent-foreground",
          status.tone === "quiet" && "bg-muted text-muted-foreground",
        )}
      >
        {status.tone === "done" && <Check className="size-3 shrink-0" aria-hidden />}
        {status.text}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}

// ---------- one country ----------

function CountryDetails({
  countryCode,
  arrival,
  today,
  sample,
  onSample,
  cards,
  onOpenCard,
  onSaveCard,
  book,
}: {
  countryCode: string;
  arrival: CountryArrivals | undefined;
  today: string;
  sample: boolean;
  onSample: (sample: boolean) => void;
  cards: ArrivalCard[];
  onOpenCard: (card: ArrivalCard) => void;
  onSaveCard: (arrivalDate: string | null) => void;
  book: TravellerBook;
}) {
  const { tripId, trip, me } = useTrip();
  const form = formFor(countryCode);
  const permit = PERMITS[countryCode];
  const name = countryName(countryCode);
  const stays = arrival?.stays ?? [];
  const visit = currentVisit(stays, today);
  const dates = stays[visit] ?? null;
  const here = new Set(
    trip.destinations.filter((d) => d.countryCode === countryCode).map((d) => d.id),
  );
  const hotels = trip.places.filter(
    (p) => p.category === "stay" && p.destinationId && here.has(p.destinationId),
  );
  const hasForm = Boolean(form?.fields?.length);

  const finished = form?.need !== "none" && (
    <Section
      title="Finished cards"
      description="Keep the QR code, PDF or reference number the official form gives you. Only you see it unless you share it."
    >
      {cards.length > 0 && (
        <div className="mb-3">
          <CardList cards={cards} myUserId={me.user.id} onOpen={onOpenCard} />
        </div>
      )}
      <button
        type="button"
        onClick={() => onSaveCard(dates?.arrive ?? null)}
        className={cn(secondaryButton, "w-full")}
      >
        <Plus className="size-4" aria-hidden /> Save a card
      </button>
    </Section>
  );

  return (
    <article className="space-y-4" aria-label={`${name} arrival card`}>
      <header>
        <h2 className="font-display text-2xl font-semibold tracking-tight">
          <span aria-hidden>{flagEmoji(countryCode)} </span>
          {name}
        </h2>
        {/* With a permit above it, the form's name goes on its own box instead. */}
        {form?.name && !permit && (
          <p className="mt-0.5 text-sm text-muted-foreground">{form.name}</p>
        )}
      </header>

      {/* At the counter the saved card matters more than the form. */}
      {cards.length > 0 && finished}

      {!form ? (
        <Section>
          <p className="text-sm">
            We haven't checked what {name} asks for on arrival, so there's no link here. Look on the
            website of its immigration department or embassy, and be wary of sites that charge a
            fee.
          </p>
        </Section>
      ) : (
        <>
          {permit && (
            <PermitCard
              permit={permit}
              stays={stays}
              // A country picked just to read about it isn't on the trip's dates.
              status={permitStatus(
                permit,
                stays,
                today,
                arrival && trip.trip,
                trip.checklist,
                me.user.id,
              )}
              today={today}
            />
          )}
          <OfficialForm
            form={form}
            stays={stays}
            today={today}
            title={permit && (form.name ?? "Good to know")}
          />

          {hasForm && (
            <>
              <div
                role="group"
                aria-label="Which answers to show"
                className="grid grid-cols-2 rounded-full bg-muted p-1"
              >
                <Toggle pressed={!sample} onClick={() => onSample(false)}>
                  My answers
                </Toggle>
                <Toggle pressed={sample} onClick={() => onSample(true)}>
                  Malaysian sample
                </Toggle>
              </div>
              {sample ? (
                <SampleAnswers form={form} />
              ) : (
                <MyAnswers
                  form={form}
                  visitId={stayId(tripId, countryCode, visit)}
                  dates={dates}
                  hotels={hotels}
                  book={book}
                />
              )}
            </>
          )}
        </>
      )}

      {!cards.length && finished}

      {form && (
        <p className="px-1 text-xs text-muted-foreground">
          Rules change. Check the official page before you travel. Checked{" "}
          {longDate(ARRIVAL_CHECKED)}; sources:{" "}
          {form.sources.map((source, i) => (
            <span key={source.url}>
              {i > 0 && ", "}
              <ExternalLink
                href={source.url}
                variant="plain"
                className="inline min-h-0 text-xs underline [&>svg]:inline [&>svg]:size-3 [&>svg]:align-[-1px]"
              >
                {source.label}
              </ExternalLink>
            </span>
          ))}
          .
        </p>
      )}
    </article>
  );
}

function Toggle({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "min-h-11 rounded-full px-3 text-sm font-semibold",
        pressed ? "bg-card text-foreground shadow-card" : "text-muted-foreground",
      )}
    >
      {children}
    </button>
  );
}

const domainOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

function timingText(form: ArrivalForm, timing: CardTiming): string | null {
  if (form.need !== "required" && form.need !== "optional") return null;
  if (timing.state === "early")
    return `Opens ${longDate(timing.opens)} for your arrival on ${longDate(timing.arrival)}.`;
  if (timing.state === "open")
    return timing.opens
      ? `Open now for your arrival on ${longDate(timing.arrival)}.`
      : `You arrive on ${longDate(timing.arrival)}.`;
  if (timing.state === "past") return `You arrived on ${longDate(timing.arrival)}.`;
  return null;
}

/** What's needed, when, and the government's own link with its address in view. */
function OfficialForm({
  form,
  stays,
  today,
  title,
}: {
  form: ArrivalForm;
  stays: CountryArrivals["stays"];
  today: string;
  title?: string | undefined;
}) {
  const timing = cardTiming(stays, form.opensDaysBefore ?? null, today);
  const when = timingText(form, timing);
  const facts = [
    ["When", form.window],
    ["Cost", form.fee],
    ["You get", form.youGet],
    ["Malaysian passport", form.entry],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));

  return (
    <Section {...(title && { title })}>
      <p className="text-sm">{form.summary}</p>
      {when && (
        <p className="mt-3 rounded-xl bg-clay-soft p-3 text-sm font-semibold text-clay">{when}</p>
      )}
      {facts.length > 0 && (
        <dl className="mt-3 space-y-2 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {form.url && (
        <div className="mt-4 space-y-2">
          <ExternalLink href={form.url} variant="solid" className="w-full">
            {form.need === "required" || form.need === "optional"
              ? "Open the official form"
              : "Open the official page"}
          </ExternalLink>
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="mt-px size-3.5 shrink-0" aria-hidden />
            <span>
              Opens <span className="font-semibold text-foreground">{domainOf(form.url)}</span>,{" "}
              {form.runBy
                ? `run for the government by ${form.runBy}.`
                : "the government's own site."}
              {(form.need === "required" || form.need === "optional") &&
                " You fill it in and send it there."}
              {form.fee?.startsWith("Free") &&
                " It's free, so a site that asks you to pay for it isn't the official one."}
            </span>
          </p>
          {form.app && (
            <ExternalLink href={form.app.url} className="w-full">
              {form.app.name}
            </ExternalLink>
          )}
        </div>
      )}
      {(form.need === "required" || form.need === "optional") && timing.state !== "past" && (
        <RemindMe form={form} opens={timing.state === "early" ? timing.opens : null} />
      )}
      {form.tips && form.tips.length > 0 && (
        <ul className="mt-4 list-disc space-y-1.5 border-t border-border pt-3 pl-5 text-sm">
          {form.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      )}
      {form.unconfirmed && (
        <p className="mt-3 text-xs text-muted-foreground">Not confirmed: {form.unconfirmed}</p>
      )}
    </Section>
  );
}

/** Puts the form on the person's own checklist, once. */
function RemindMe({ form, opens }: { form: ArrivalForm; opens: string | null }) {
  const { trip, actions, me } = useTrip();
  const task = `${countryName(form.countryCode)} arrival card`;
  const added = trip.checklist.some(
    // A ticked-off one was for an earlier visit.
    (item) => item.ownerUserId === me.user.id && !item.done && item.label.startsWith(task),
  );
  if (added)
    return (
      <p className="mt-2 flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground">
        <Check className="size-4" aria-hidden /> On your checklist
      </p>
    );
  return (
    <button
      type="button"
      onClick={() => {
        actions.addChecklistItem(opens ? `${task} (from ${longDate(opens)})` : task, {
          personal: true,
        });
        toast.success("Added to your own checklist");
      }}
      className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-primary"
    >
      <Bell className="size-4" aria-hidden /> Add to my checklist
    </button>
  );
}
