/**
 * One country's form, question by question: the person's own answers to fill in and copy, or
 * the sample. What's typed is kept on this device only (see src/lib/travellers.ts).
 */
import { Check, ChevronDown, Copy, Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { DateField } from "@/components/DatePicker";
import { ConfirmButton, inputClass, Section } from "@/components/more/ui";
import {
  formatDate,
  isCountryDetail,
  isDateDetail,
  keptAnswer,
  keptAt,
  sampleAnswer,
  typedDate,
  writtenAnswer,
  writtenNote,
  type ArrivalForm,
  type FormField,
} from "@/lib/arrival-forms";
import type { Stay } from "@/lib/arrival-cards";
import { longDate } from "@/lib/calendar";
import { allCountryOptions } from "@/lib/countries";
import { travellerLabel, type StayDetails, type TravellerBook } from "@/lib/travellers";
import { cn } from "@/lib/utils";

/** The form's questions in order, grouped under its own headings. */
function bySection(fields: FormField[]): { section: string; fields: FormField[] }[] {
  const groups: { section: string; fields: FormField[] }[] = [];
  for (const field of fields) {
    const last = groups.at(-1);
    if (last?.section === field.section) last.fields.push(field);
    else groups.push({ section: field.section, fields: [field] });
  }
  return groups;
}

// ---------- the person's own answers ----------

export function MyAnswers({
  form,
  visitId,
  dates,
  hotels,
  book,
}: {
  form: ArrivalForm;
  /** Which visit the flight, hotel and purpose belong to (see `stayId`). */
  visitId: string;
  /** The trip's dates for this visit, used until other dates are picked. */
  dates: Stay | null;
  /** Places saved on the trip as somewhere to stay here. */
  hotels: { id: string; name: string; address: string | null; phone: string | null }[];
  book: TravellerBook;
}) {
  const { person, people } = book;
  const stay: StayDetails = {
    ...(dates?.arrive && { arriveDate: dates.arrive }),
    ...(dates?.leave && { leaveDate: dates.leave }),
    ...book.stay(visitId),
  };
  const fields = form.fields ?? [];
  const asksName = fields.some((f) => f.detail === "stayName");
  const asksStay = asksName || fields.some((f) => f.detail === "stayAddress");
  const otherPassport = person.nationality && person.nationality !== "MY";
  const name = travellerLabel(person);

  function keep(saved: boolean) {
    if (!saved) toast.error("This browser isn't letting Wayfare keep your details.");
  }
  function save(field: FormField, value: string) {
    const at = keptAt(form, field);
    keep(
      at.person
        ? book.savePerson({ [at.key]: value })
        : book.saveStay(visitId, { [at.key]: value }),
    );
  }

  return (
    <div className="space-y-4">
      <Section
        title="Who is it for?"
        description="Passport and travel details stay on this device. They're never sent to Wayfare, and signing out removes them."
      >
        <div className="flex flex-wrap items-center gap-2">
          {people.map((t, i) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={t.id === person.id}
              onClick={() => book.choose(t.id)}
              className={cn(
                "min-h-11 max-w-full truncate rounded-full border px-4 text-sm font-semibold",
                t.id === person.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card",
              )}
            >
              {travellerLabel(t) ||
                (book.isNew && t.id === person.id ? "New person" : `Person ${i + 1}`)}
            </button>
          ))}
          {people.length > 0 && !book.isNew && (
            <button
              type="button"
              onClick={book.addNew}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-dashed border-border px-4 text-sm font-semibold"
            >
              <Plus className="size-4" aria-hidden /> Add someone
            </button>
          )}
          {people.length === 0 && (
            <p className="text-sm">
              Fill in the answers below once. They're ready for every other country too.
            </p>
          )}
        </div>
        {otherPassport && (
          <p className="mt-3 rounded-xl bg-clay-soft p-3 text-sm text-clay">
            The guidance here is written for a Malaysian passport. With another passport, the
            passport, visa and exemption answers can be different.
          </p>
        )}
        {!book.isNew && (
          <ConfirmButton
            className="mt-1 min-h-11 text-left text-sm font-medium text-muted-foreground underline underline-offset-4"
            title={`Forget ${name || "this person"}'s details?`}
            description="This removes them from this device. Saved arrival cards stay."
            confirmLabel="Forget details"
            onConfirm={() => book.forget(person.id)}
          >
            Forget {name || "this person"}'s details
          </ConfirmButton>
        )}
      </Section>

      {asksStay && hotels.length > 0 && (
        <Section title="Staying at a place from this trip?">
          <div className="flex flex-wrap gap-2">
            {hotels.map((hotel) => (
              <button
                key={hotel.id}
                type="button"
                onClick={() =>
                  // Everything about the last hotel goes, even what this one can't replace.
                  keep(
                    book.saveStay(visitId, {
                      stayName: hotel.name,
                      stayAddress: asksName ? (hotel.address ?? "") : nameAndAddress(hotel),
                      stayPhone: hotel.phone ?? "",
                      stayCity: "",
                      stayPostcode: "",
                    }),
                  )
                }
                className="min-h-11 max-w-full truncate rounded-full border border-border bg-card px-4 text-sm font-semibold"
              >
                Use {hotel.name}
              </button>
            ))}
          </div>
        </Section>
      )}

      {bySection(fields).map((group) => (
        <Section key={group.section} title={group.section}>
          <ul className="space-y-5">
            {group.fields.map((field) => (
              // Keyed by person: a half-typed date must never carry over to someone else.
              <li key={`${person.id}-${field.id}`}>
                <AnswerRow
                  field={field}
                  kept={keptAnswer(form, field, person, stay)}
                  written={writtenAnswer(form, field, person, stay)}
                  note={
                    writtenNote(form, field, person, stay) ??
                    (field.detail === "arriveDate" ? otherDate(stay.arriveDate, dates) : null)
                  }
                  onChange={(value) => save(field, value)}
                />
              </li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}

/** For a form with one box for both. */
function nameAndAddress({ name, address }: { name: string; address: string | null }): string {
  if (!address) return name;
  return address.toLowerCase().startsWith(name.toLowerCase()) ? address : `${name}, ${address}`;
}

/** The trip has moved since an arrival date was picked by hand. */
function otherDate(picked: string | undefined, dates: Stay | null): string | null {
  return picked && dates && picked !== dates.arrive
    ? `Your trip says you arrive on ${longDate(dates.arrive)}`
    : null;
}

function AnswerRow({
  field,
  kept,
  written,
  note,
  onChange,
}: {
  field: FormField;
  kept: string;
  written: string;
  note: string | null;
  onChange: (value: string) => void;
}) {
  const id = useId();
  if (field.kind)
    return (
      <>
        <Question field={field} />
        {field.kind === "declaration" && (
          <p className="mt-1 text-sm text-muted-foreground">
            Answer this yourself on the official form. Wayfare doesn't keep it.
          </p>
        )}
        <Guidance field={field} />
      </>
    );
  return (
    <>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <label htmlFor={id} className="min-w-0">
          <Question field={field} />
        </label>
        {written && <CopyButton text={written} label={field.label} />}
      </div>
      <AnswerInput id={id} field={field} value={kept} onChange={onChange} />
      {note && <p className="mt-1 text-xs text-muted-foreground">{note}</p>}
      <Guidance field={field} />
    </>
  );
}

function Question({ field }: { field: FormField }) {
  return (
    <span className="block text-sm font-semibold">
      {field.label}
      {field.optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      {field.when && (
        <span className="block text-xs font-normal text-muted-foreground">{field.when}</span>
      )}
    </span>
  );
}

function AnswerInput({
  id,
  field,
  value,
  onChange,
}: {
  id: string;
  field: FormField;
  value: string;
  onChange: (value: string) => void;
}) {
  if (field.detail === "arriveDate" || field.detail === "leaveDate")
    return (
      <DateField
        id={id}
        value={value || null}
        onChange={(date) => onChange(date ?? "")}
        title={field.label}
      />
    );
  if (isDateDetail(field.detail)) return <TypedDate id={id} value={value} onChange={onChange} />;
  if (isCountryDetail(field.detail))
    return (
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      >
        <option value="">Choose a country</option>
        {allCountryOptions().map((c) => (
          <option key={c.code} value={c.code}>
            {c.name}
          </option>
        ))}
      </select>
    );
  const options = field.options ?? (field.detail === "sex" ? ["FEMALE", "MALE"] : null);
  if (options)
    return (
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      >
        <option value="">Choose</option>
        {/* A shared answer another country's form worded differently still shows. */}
        {value && !options.includes(value) && <option value={value}>{value}</option>}
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  return (
    <input
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      maxLength={200}
      autoComplete="off"
      autoCapitalize={field.detail === "email" ? "none" : "characters"}
      spellCheck={false}
      type={field.detail === "email" ? "email" : "text"}
      inputMode={
        field.detail === "phone" || field.detail === "stayPhone"
          ? "tel"
          : field.detail === "stayPostcode"
            ? "numeric"
            : undefined
      }
      className={inputClass}
    />
  );
}

/** Birth and passport dates are quicker typed than found in a calendar. */
function TypedDate({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (iso: string) => void;
}) {
  const [text, setText] = useState(value ? formatDate(value) : "");
  const [left, setLeft] = useState(false);
  const wrong = left && text !== "" && !typedDate(text);
  return (
    <>
      <input
        id={id}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setLeft(false);
          onChange(typedDate(e.target.value) ?? "");
        }}
        onBlur={() => {
          const date = typedDate(text);
          if (date) setText(formatDate(date));
          setLeft(true);
        }}
        placeholder="DD/MM/YYYY"
        autoComplete="off"
        maxLength={12}
        aria-invalid={wrong}
        aria-describedby={wrong ? `${id}-wrong` : undefined}
        className={inputClass}
      />
      {wrong && (
        <p id={`${id}-wrong`} className="mt-1 text-xs text-destructive">
          Type a real date as day/month/year, for example 09/03/1994.
        </p>
      )}
    </>
  );
}

/**
 * What a Malaysian passport holder puts, and what the question means. In the sample it's all
 * open, and an answer the sample box already shows isn't said twice.
 */
function Guidance({ field, shown }: { field: FormField; shown?: string }) {
  const open = shown !== undefined;
  const more = field.meaning || field.watch;
  const answer = field.answer === shown ? undefined : field.answer;
  if (!answer && !more && !field.unconfirmed && !field.noRule) return null;
  return (
    <div className="mt-2 space-y-1 border-l-2 border-primary/30 pl-3 dark:border-input text-sm">
      {answer && (
        <p>
          <span className="text-muted-foreground">Malaysian passport: </span>
          <span className="font-medium">{answer}</span>
        </p>
      )}
      {field.noRule && (
        <p className="text-xs text-muted-foreground">
          We found no official rule for this, so treat it as a suggestion.
        </p>
      )}
      {more &&
        (open ? (
          <Meaning field={field} />
        ) : (
          <details className="group">
            <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 font-medium text-primary [&::-webkit-details-marker]:hidden">
              What it means
              <ChevronDown
                className="size-4 transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <Meaning field={field} />
          </details>
        ))}
      {field.unconfirmed && (
        <p className="text-xs text-muted-foreground">
          Not confirmed on an official page. The form's wording may differ.
        </p>
      )}
    </div>
  );
}

function Meaning({ field }: { field: FormField }): ReactNode {
  return (
    <div className="space-y-1 text-muted-foreground">
      {field.meaning && <p>{field.meaning}</p>}
      {field.watch && (
        <p>
          <span className="font-semibold text-clay">Watch out: </span>
          {field.watch}
        </p>
      )}
    </div>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error("Couldn't copy. Press and hold the text instead.");
        }
      }}
      className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-primary"
    >
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

// ---------- the sample ----------

export function SampleAnswers({ form }: { form: ArrivalForm }) {
  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-accent p-3 text-sm text-accent-foreground">
        A made-up Malaysian traveller on holiday, to show what goes where. Don't copy these details:
        use your own.
      </p>
      {bySection(form.fields ?? []).map((group) => (
        <Section key={group.section} title={group.section}>
          <dl className="space-y-4">
            {group.fields.map((field) => {
              const shown = sampleAnswer(form, field) || field.answer || "Leave empty";
              return (
                <div key={field.id}>
                  <dt>
                    <Question field={field} />
                  </dt>
                  <dd>
                    <p className="mt-1.5 rounded-xl border border-dashed border-border bg-background px-3 py-2.5 text-sm font-medium break-words">
                      {shown}
                    </p>
                    <Guidance field={field} shown={shown} />
                  </dd>
                </div>
              );
            })}
          </dl>
        </Section>
      ))}
    </div>
  );
}
