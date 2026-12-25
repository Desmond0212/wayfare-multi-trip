/**
 * What a Malaysian passport holder must have before travelling: a visa or a travel permit such as
 * K-ETA. Kept apart from the arrival guides because the trip's home screen shows these, and the
 * guides are too big to load there. Same rule as the guides: only facts from government pages.
 */
import type { Stay } from "@/lib/arrival-cards";
import { addDays, longDate } from "@/lib/calendar";
import { countryName } from "@/lib/countries";
import type { ChecklistItem } from "@/lib/model";

export interface Permit {
  countryCode: string;
  /** The way it follows "Apply for": "a K-ETA". */
  name: string;
  /** On its own: "K-ETA". */
  label: string;
  /** The government's own page where the application starts. */
  url: string;
  /** What the button says when "Apply for ..." would promise more than the page does. */
  button?: string;
  /** One line under the button, on the home screen too: a step that's easy to miss. */
  note?: string;
  /** Other official pages the application needs. */
  links?: { name: string; url: string }[];
  /** The company, when the government has one run its site at another address. */
  runBy?: string;
  /** The government's app for the same. */
  app?: { name: string; ios: string; android: string };
  /** Who needs it, and who doesn't. */
  who: string;
  /** Wayfare reminds people to apply this many days before they arrive. */
  applyDaysBefore: number;
  /** Where that number comes from: the official advice, or how long it takes and our margin. */
  when: string;
  /**
   * The most days before arrival to apply. "opens": the site takes nothing earlier. "expires":
   * it does, but the permit could expire before the trip. `how` narrows that ("online"), and
   * `oneVisit` drops it when the trip goes there more than once and needs the longer permit.
   */
  earliest?: {
    daysBefore: number;
    why: "opens" | "expires";
    how?: string;
    oneVisit?: boolean;
  };
  /** The government's own last day, and what to say once it has passed. */
  closes?: { daysBefore: number; text: string };
  /** The visa can also be bought at the border: the official form for that. */
  onArrival?: { url: string; button: string };
  /** Shown when the trip enters the country more than once. */
  twice?: string;
  /** Each entry needs a new one, so each has its own line on the checklist. */
  perEntry?: boolean;
  cost: string;
  /** What the traveller gets, and how long it lasts. */
  youGet: string;
  /** To have ready before starting. */
  prepare: string[];
}

/** `estimated`: only the trip's start is known, so the real arrival may be later. */
export type PermitTiming =
  | { state: "no-date" }
  | {
      state: "early";
      arrival: string;
      from: string;
      by: string;
      why: "opens" | "expires";
      estimated?: boolean;
    }
  | { state: "open"; arrival: string; by: string; estimated?: boolean }
  /** The apply-by day has passed. `last` is the government's own last day, if it has one. */
  | { state: "late"; arrival: string; by: string; last?: string; estimated?: boolean }
  /** The government no longer takes applications for this arrival. */
  | { state: "closed"; arrival: string; by: string }
  | { state: "past" };

export interface TripDates {
  startDate: string | null;
  endDate: string | null;
}

/**
 * Where the next arrival stands. `trip` helps for a country of the trip that has no day of its
 * own yet; leave it out for a country that isn't on the trip.
 */
export function permitTiming(
  permit: Permit,
  stays: Stay[],
  today: string,
  trip?: TripDates | null,
): PermitTiming {
  const next = stays.find((s) => s.arrive >= today)?.arrive;
  if (stays.length ? !next : trip?.endDate && trip.endDate < today) return { state: "past" };
  // Nobody arrives before the trip starts, so counting from there is never too late.
  const arrival = next ?? trip?.startDate;
  if (!arrival || arrival < today) return { state: "no-date" };
  const estimated = !next && { estimated: true };

  const by = addDays(arrival, -permit.applyDaysBefore);
  const { earliest, closes } = permit;
  if (earliest && !(earliest.oneVisit && stays.length > 1)) {
    const from = addDays(arrival, -earliest.daysBefore);
    if (today < from) return { state: "early", arrival, from, by, why: earliest.why, ...estimated };
  }
  if (today <= by) return { state: "open", arrival, by, ...estimated };
  if (!closes || estimated) return { state: "late", arrival, by, ...estimated };
  const last = addDays(arrival, -closes.daysBefore);
  return today > last ? { state: "closed", arrival, by } : { state: "late", arrival, by, last };
}

/** What to do now, in one line: "Apply by Thu, 1 Apr 2027". */
export function applyWhen(permit: Permit, timing: PermitTiming, today: string): string {
  const orThere = permit.onArrival ? ", or get it when you arrive" : "";
  const counted =
    "estimated" in timing && timing.estimated ? " Counted from the start of your trip." : "";
  switch (timing.state) {
    case "early": {
      const how = permit.earliest?.how ? ` ${permit.earliest.how}` : "";
      const wait =
        timing.why === "opens"
          ? `Applications open ${longDate(timing.from)}.`
          : `Don't apply${how} before ${longDate(timing.from)}: the ${permit.name.replace(/^an? /, "")} could expire before you arrive.`;
      return `${wait} Apply by ${longDate(timing.by)}${orThere}.${counted}`;
    }
    case "open":
      return `Apply by ${longDate(timing.by)}${orThere}${counted && `.${counted}`}`;
    case "late":
      if (permit.onArrival)
        return timing.estimated
          ? "Get it when you arrive"
          : `Get it when you arrive on ${longDate(timing.arrival)}`;
      if (timing.last) return `Apply now: the last day is ${longDate(timing.last)}`;
      if (timing.estimated) return `Apply now: your trip starts on ${longDate(timing.arrival)}`;
      if (timing.arrival === today) return `You arrive today, and you need ${permit.name}`;
      return `Apply now: you arrive on ${longDate(timing.arrival)}`;
    case "closed":
      return permit.closes?.text ?? "";
    default:
      return `Apply before you travel${orThere}`;
  }
}

export interface PermitStatus {
  /** The checklist line's exact words. */
  task: string;
  /** Which entry this is about, counted from 1: only above 1 when each needs its own permit. */
  entry: number;
  /** The person's own lines called that. More than one when two devices added it. */
  items: ChecklistItem[];
  done: boolean;
  timing: PermitTiming;
}

/**
 * Where this person stands with a permit. "Done" is a ticked line on their own checklist, so it
 * follows them to their other devices and nobody else on the trip sees it. When every entry
 * needs its own permit, this is the first one still to come that isn't done.
 */
export function permitStatus(
  permit: Permit,
  stays: Stay[],
  today: string,
  trip: TripDates | null | undefined,
  checklist: ChecklistItem[],
  myUserId: string,
): PermitStatus {
  const entry = (index: number): PermitStatus => {
    const task =
      `${permit.label} for ${countryName(permit.countryCode)}` +
      (index > 0 ? ` (visit ${index + 1})` : "");
    const items = linesCalled(task, checklist, myUserId);
    return {
      task,
      entry: index + 1,
      items,
      done: items.some((item) => item.done),
      timing: permitTiming(permit, index ? stays.slice(index) : stays, today, trip),
    };
  };
  if (!permit.perEntry || stays.length < 2) return entry(0);
  const ahead = stays.flatMap((s, index) => (s.arrive >= today ? [entry(index)] : []));
  return ahead.find((e) => !e.done) ?? ahead.at(-1) ?? entry(stays.length - 1);
}

/**
 * The person's own lines called exactly `task`. "K-ETA for South Korea (Mum)" is somebody
 * else's: it must neither hide this person's reminder nor be ticked for them.
 */
function linesCalled(task: string, checklist: ChecklistItem[], myUserId: string) {
  return checklist.filter(
    (item) =>
      (item.ownerUserId === myUserId || item.ownerUserId === "me") &&
      item.label.trim().toLowerCase() === task.toLowerCase(),
  );
}
