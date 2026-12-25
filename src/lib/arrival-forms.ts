/**
 * What each country asks for on arrival, and how to fill it in with a Malaysian passport.
 * The countries themselves are in arrival-form-data.ts; this file is the shape and the rules.
 *
 * Wayfare can't send these forms: governments offer no way for an app to do it, and the person
 * must declare the answers themselves. So the app keeps the answers, explains each question,
 * and links to the official form.
 */
import { countryName } from "@/lib/countries";
import {
  isPersonKey,
  type DetailKey,
  type OwnKey,
  type PersonDetails,
  type StayDetails,
} from "@/lib/travellers";

export interface FormField {
  /** Unique within the form. */
  id: string;
  /** The question as the official form words it. */
  label: string;
  section: string;
  optional?: boolean;
  /** When the form asks it only sometimes: "Only by land". */
  when?: string;
  /** Filled from details typed once and used for every country. */
  detail?: DetailKey;
  /**
   * Without `detail` an answer is kept with the visit and shared by everyone travelling
   * together (purpose, transport). A question about one person must have a `detail` or this.
   */
  perPerson?: boolean;
  /** Filled in to start with, for a Malaysian passport on holiday. */
  preset?: string;
  /** The form's own choices, when they are few enough to list. */
  options?: string[];
  /** What a Malaysian passport holder on holiday puts. */
  answer?: string;
  /** What the question means, in plain words. */
  meaning?: string;
  /** What people get wrong. */
  watch?: string;
  /**
   * The sample's value, when it isn't the preset or the sample person's detail. For a country it
   * is also how this form words Malaysia ("MALAYSIAN").
   */
  sample?: string;
  /**
   * Nothing to type here. "declaration": health, criminal record, customs and the like, which
   * Wayfare explains but never keeps. "skip": left empty, or just a tick.
   */
  kind?: "declaration" | "skip";
  /**
   * How the form wants a shared detail written. "letters": letters and spaces only (A/L becomes
   * AL). "plain": letters, numbers, spaces and . , - only. "digits": no dashes or spaces.
   * "phone": without the country code and first 0. "phonePlus": +60123456789. "phoneDigits":
   * 60123456789. "phoneJapan": a Japanese number, digits only, starting with 0. "flight": the
   * digits only.
   */
  write?:
    | "letters"
    | "plain"
    | "digits"
    | "phone"
    | "phonePlus"
    | "phoneDigits"
    | "phoneJapan"
    | "flight";
  /** For a date this form writes differently from its others. */
  dateFormat?: DateFormat;
  /** We couldn't see this question on an official page or form; its wording may differ. */
  unconfirmed?: boolean;
  /** The government gives no rule for this answer (mostly how to split a Malaysian name). */
  noRule?: boolean;
}

export interface ArrivalForm {
  countryCode: string;
  /** What a Malaysian passport holder has to do. */
  need:
    | "required"
    | "optional"
    /** Filled in by hand on the plane or at the border. */
    | "paper"
    /** No arrival card, but something else to get first, named in `other`. */
    | "other"
    | "none";
  /**
   * What the list of countries says, in two to four words. Needed with "other" ("ETA needed");
   * otherwise only when the usual words would mislead ("Online or on paper").
   */
  other?: string;
  /** Something a Malaysian passport needs besides the card, and gets first ("ETA"). */
  also?: { what: string; url: string };
  /** The form's official name; null when the country has none. */
  name: string | null;
  /** The government's own page. Never a visa agent's. */
  url: string | null;
  /** The company, when the government has one run its site at another address. */
  runBy?: string;
  /** A government app that does the same. */
  app?: { name: string; url: string };
  /** One or two sentences: who needs it and what it is. */
  summary: string;
  /** When it can be sent, in words. */
  window?: string;
  /** Calendar days before arrival that the form opens; null when there's no earliest day. */
  opensDaysBefore?: number | null;
  fee?: string;
  /** What the government gives back ("A QR code by email"). */
  youGet?: string;
  /** Entry rule for a Malaysian passport on holiday. */
  entry?: string;
  tips?: string[];
  /** How the form writes dates. */
  dateFormat?: DateFormat;
  fields?: FormField[];
  /** The made-up trip in the sample. */
  sampleStay?: StayDetails;
  /** What we couldn't confirm, in words. */
  unconfirmed?: string;
  sources: { label: string; url: string }[];
}

export type DateFormat = "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY/MM/DD" | "YYYY-MM-DD" | "DD MMM YYYY";

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

export function formatDate(iso: string, format: DateFormat = "DD/MM/YYYY"): string {
  const [year, month, day] = iso.split("-");
  if (!year || !month || !day) return iso;
  return format
    .replace("YYYY", year)
    .replace("MMM", MONTHS[Number(month) - 1] ?? month)
    .replace("MM", month)
    .replace("DD", day);
}

/** A date typed as day/month/year ("9/3/1994", "09031994"); null until it's a real day. */
export function typedDate(text: string): string | null {
  const parts =
    /^\s*(\d{1,2})[\s/.-]+(\d{1,2})[\s/.-]+(\d{4})\s*$/.exec(text) ??
    /^\s*(\d{2})(\d{2})(\d{4})\s*$/.exec(text);
  if (!parts) return null;
  const [day, month, year] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  const real = date.getUTCMonth() === month - 1 && date.getUTCDate() === day && year >= 1900;
  return real ? date.toISOString().slice(0, 10) : null;
}

const DATE_DETAILS = new Set<string>([
  "birthDate",
  "passportIssued",
  "passportExpiry",
  "arriveDate",
  "leaveDate",
]);
export const isDateDetail = (key: string | undefined) => key !== undefined && DATE_DETAILS.has(key);
export const isCountryDetail = (key: string | undefined) =>
  key === "nationality" || key === "birthCountry" || key === "homeCountry";

// ---------- where an answer is kept ----------

type FormRef = Pick<ArrivalForm, "countryCode" | "dateFormat">;

/** Whether the answer belongs to one person rather than to the visit, and under which key. */
export function keptAt(
  form: FormRef,
  field: FormField,
): { person: true; key: keyof PersonDetails } | { person: false; key: keyof StayDetails } {
  if (field.detail)
    return isPersonKey(field.detail)
      ? { person: true, key: field.detail }
      : { person: false, key: field.detail };
  const own: OwnKey = field.perPerson ? `own:${form.countryCode}:${field.id}` : `own:${field.id}`;
  return { person: Boolean(field.perPerson), key: own };
}

/** The answer as kept, or the preset until something is typed. */
export function keptAnswer(
  form: FormRef,
  field: FormField,
  person: PersonDetails,
  stay: StayDetails,
): string {
  const at = keptAt(form, field);
  const typed = at.person ? person[at.key] : stay[at.key];
  if (typed) return typed;
  // Presets are for Malaysian passports: "-" as the family name is wrong for most others.
  return typed === undefined && isMalaysian(person) ? (field.preset ?? "") : "";
}

// ---------- how it goes on the form ----------

/** Presets, and a number without a country code, are Malaysian until a nationality says otherwise. */
const isMalaysian = (person: PersonDetails) => !person.nationality || person.nationality === "MY";

/**
 * Malaysia's code and the number without its first 0, however it was typed ("012-345 6789",
 * "+60 12…", "12-345 6789"); null for a number that can't be split for sure.
 */
function splitPhone(phone: string, person: PersonDetails): { code: string; number: string } | null {
  const digits = phone.replace(/[^\d+]/g, "");
  const national =
    /^(?:\+|00)?60(\d{8,11})$/.exec(digits)?.[1] ??
    (isMalaysian(person) ? /^(0\d{8,10}|1\d{8,9})$/.exec(digits)?.[1] : undefined);
  return national ? { code: "60", number: national.replace(/^0/, "") } : null;
}

/** The airline's code has a letter in it, so a train or plate number isn't taken for a flight. */
const splitFlight = (flight: string) =>
  /^([A-Z][A-Z0-9]|\d[A-Z])\s*(\d{1,4})$/i.exec(flight.trim());

/** The answer the way it goes on the official form, ready to copy. */
export function writtenAnswer(
  form: FormRef,
  field: FormField,
  person: PersonDetails,
  stay: StayDetails,
): string {
  const kept = keptAnswer(form, field, person, stay);
  if (!kept) return "";
  if (isDateDetail(field.detail)) return formatDate(kept, field.dateFormat ?? form.dateFormat);
  // The sample person is Malaysian, so the sample is how this form words Malaysia.
  if (isCountryDetail(field.detail))
    return kept === "MY" && field.sample ? field.sample : countryName(kept).toUpperCase();
  if (field.write === "letters")
    return kept
      .replace(/-/g, " ")
      .replace(/[^\p{L} ]/gu, "")
      .replace(/ +/g, " ")
      .trim();
  if (field.write === "plain")
    return kept
      .replace(/&/g, " AND ")
      .replace(/[^\p{L}\d .,-]/gu, "")
      .replace(/ +/g, " ")
      .trim();
  if (field.write === "digits") return kept.replace(/\D/g, "");
  if (field.write === "phoneJapan")
    return kept.replace(/^\s*(?:\+|00)81[\s-]*(?:\(0\)|0)?/, "0").replace(/\D/g, "");
  if (field.write === "phone") return splitPhone(kept, person)?.number ?? kept;
  if (field.write === "phonePlus" || field.write === "phoneDigits") {
    const split = splitPhone(kept, person);
    const full = split ? `+${split.code}${split.number}` : kept.replace(/[^\d+]/g, "");
    return field.write === "phonePlus" ? full : full.replace("+", "");
  }
  if (field.detail === "flightIn" || field.detail === "flightOut") {
    const flight = splitFlight(kept);
    if (flight)
      return field.write === "flight" ? flight[2]! : (flight[1]! + flight[2]!).toUpperCase();
  }
  return kept;
}

/** Said under the box when the form wants something other than what was typed. */
export function writtenNote(
  form: FormRef,
  field: FormField,
  person: PersonDetails,
  stay: StayDetails,
): string | null {
  const kept = keptAnswer(form, field, person, stay);
  const written = writtenAnswer(form, field, person, stay);
  if (!kept || written === kept) return null;
  const phone = field.write === "phone" ? splitPhone(kept, person) : null;
  if (phone) return `On the form: country code ${phone.code}, then ${phone.number}`;
  const flight = field.write === "flight" ? splitFlight(kept) : null;
  if (flight) return `On the form: airline ${flight[1]!.toUpperCase()}, then number ${flight[2]}`;
  if (isCountryDetail(field.detail)) return null;
  // Typed dates already read day/month/year; only another order is worth pointing out.
  if (isDateDetail(field.detail) && isPersonKey(field.detail!) && written === formatDate(kept))
    return null;
  return `On the form: ${written}`;
}

// ---------- the sample ----------

/** A made-up person: the passport, identity card and phone numbers belong to no one. */
export const SAMPLE_PERSON: PersonDetails = {
  fullName: "NUR AISYAH BINTI AHMAD",
  passportNumber: "A12345678",
  nationality: "MY",
  sex: "FEMALE",
  birthDate: "1994-03-09",
  birthCountry: "MY",
  identityCard: "940309-00-0000",
  passportIssued: "2024-06-18",
  passportExpiry: "2029-06-18",
  passportPlace: "MALAYSIA",
  occupation: "ACCOUNTANT",
  phone: "+60 12-345 6789",
  email: "aisyah@example.com",
  homeCountry: "MY",
  homeCity: "KUALA LUMPUR",
  homeAddress: "12 JALAN CONTOH, 50000 KUALA LUMPUR",
};

export function sampleAnswer(form: ArrivalForm, field: FormField): string {
  if (field.sample !== undefined) return field.sample;
  if (field.kind === "skip") return "";
  const stay = form.sampleStay ?? {};
  const note = writtenNote(form, field, SAMPLE_PERSON, stay);
  // "60, then 123456789" says more than the number alone when the form splits it.
  if (note && (field.write === "phone" || field.write === "flight"))
    return note.replace("On the form: ", "").replace(/^./, (c) => c.toUpperCase());
  return writtenAnswer(form, field, SAMPLE_PERSON, stay) || (field.answer ?? "");
}
