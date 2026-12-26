import { Banknote, Car, Clock, Phone, Plug, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { timeDifferenceText } from "@/components/home/home-utils";
import { ExternalLink } from "@/components/ExternalLink";
import {
  ESSENTIALS_CHECKED,
  ESSENTIALS_SOURCES,
  countryName,
  currencyName,
  essentialsFor,
  flagEmoji,
  hoursBetween,
} from "@/lib/countries";
import {
  RATES_ATTRIBUTION_URL,
  formatAmount,
  getRates,
  manualRate,
  setManualRate,
} from "@/lib/money";

function deviceTimeZone(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
  } catch {
    return null;
  }
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Plug;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3 py-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </dt>
        <dd className="mt-0.5 text-sm">{children}</dd>
      </div>
    </div>
  );
}

function Money({ home, dest }: { home: string; dest: string }) {
  const [rate, setRate] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "none">("loading");
  const [manual, setManual] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [amount, setAmount] = useState("1000");

  useEffect(() => {
    let live = true;
    setManual(manualRate(home, dest));
    setStatus("loading");
    void getRates(home).then((table) => {
      if (!live) return;
      const value = table?.rates[dest];
      setRate(typeof value === "number" ? value : null);
      setStatus(typeof value === "number" ? "ok" : "none");
    });
    return () => {
      live = false;
    };
  }, [home, dest]);

  const used = manual ?? rate;
  const destAmount = Number(amount.replace(/,/g, ""));

  function saveManual() {
    const value = Number(draft);
    const next = value > 0 ? value : null;
    setManualRate(home, dest, next);
    setManual(next);
    setEditing(false);
  }

  return (
    <div>
      {used ? (
        <p className="font-semibold">
          1 {home} ≈ {formatAmount(used, dest)}
          {manual && (
            <span className="ml-1 text-xs font-normal text-muted-foreground">(your rate)</span>
          )}
        </p>
      ) : (
        <p className="text-muted-foreground">
          {status === "loading"
            ? "Getting today's rate…"
            : "No rate on this device yet. Type one below."}
        </p>
      )}
      <p className="text-xs text-muted-foreground">{currencyName(dest)}</p>

      {used && (
        <label className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-label={`Amount in ${dest}`}
            className="h-11 w-28 min-w-0 rounded-xl border border-input bg-background px-3"
          />
          <span>{dest} ≈</span>
          <span className="font-semibold">
            {Number.isFinite(destAmount) ? formatAmount(destAmount / used, home) : "—"}
          </span>
        </label>
      )}

      {editing ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span>1 {home} =</span>
          <input
            inputMode="decimal"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={`Your rate: ${dest} for 1 ${home}`}
            className="h-11 w-28 min-w-0 rounded-xl border border-input bg-background px-3"
          />
          <span>{dest}</span>
          <button
            onClick={saveManual}
            className="min-h-11 rounded-full bg-primary px-4 font-semibold text-primary-foreground"
          >
            Save
          </button>
        </div>
      ) : (
        <div className="mt-1 flex flex-wrap gap-x-3">
          <button
            onClick={() => {
              setDraft(used ? String(Number(used.toPrecision(6))) : "");
              setEditing(true);
            }}
            className="min-h-11 text-xs font-semibold text-primary underline"
          >
            {manual ? "Change your rate" : "Use my own rate"}
          </button>
          {manual && (
            <button
              onClick={() => {
                setManualRate(home, dest, null);
                setManual(null);
              }}
              className="min-h-11 text-xs font-semibold text-muted-foreground underline"
            >
              Use today's rate
            </button>
          )}
        </div>
      )}
      {!manual && rate && (
        <ExternalLink
          href={RATES_ATTRIBUTION_URL}
          variant="plain"
          className="min-h-0 text-xs text-muted-foreground"
        >
          Rates by Exchange Rate API
        </ExternalLink>
      )}
    </div>
  );
}

export function EssentialsCard({
  countryCode,
  homeCurrency,
  currency,
  canEdit,
}: {
  countryCode: string;
  homeCurrency: string;
  /** The money used in this country on the trip (chosen, else the country's own). */
  currency: string | null;
  /** Whether this person can choose the money in the trip's settings. */
  canEdit: boolean;
}) {
  const essentials = essentialsFor(countryCode);
  const name = countryName(countryCode);
  const [zone, setZone] = useState<string | null>(null);
  useEffect(() => setZone(deviceTimeZone()), []);

  if (!essentials) {
    return (
      <section
        className="rounded-2xl border border-border bg-card p-4 shadow-card"
        aria-label={`${name} essentials`}
      >
        <h2 className="font-display text-lg font-semibold">
          <span aria-hidden>{flagEmoji(countryCode)} </span>
          {name}
        </h2>
        {currency && (
          <dl className="mt-1 divide-y divide-border">
            <Row icon={Banknote} label="Money">
              {homeCurrency === currency ? (
                <p>Same money as home ({currency}).</p>
              ) : (
                <Money home={homeCurrency} dest={currency} />
              )}
            </Row>
          </dl>
        )}
        <p className="mt-2 text-sm text-muted-foreground">
          {currency
            ? `Wayfare doesn't have plugs, emergency numbers or time zones for ${name} yet.`
            : `Wayfare doesn't have essentials for ${name} yet.${canEdit ? " Choose its currency in trip settings to get a converter." : ""}`}
        </p>
      </section>
    );
  }

  const dest = currency ?? essentials.currency;
  const difference = zone ? timeDifferenceText(hoursBetween(zone, essentials.timeZone)) : null;

  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 shadow-card"
      aria-label={`${name} essentials`}
    >
      <h2 className="font-display text-lg font-semibold">
        <span aria-hidden>{flagEmoji(countryCode)} </span>
        {name} essentials
      </h2>
      <dl className="mt-1 divide-y divide-border">
        <Row icon={Banknote} label="Money">
          {homeCurrency === dest ? (
            <p>Same money as home ({dest}).</p>
          ) : (
            <Money home={homeCurrency} dest={dest} />
          )}
        </Row>
        <Row icon={Plug} label="Plugs">
          Type {essentials.plugs.join(", ")} · {essentials.voltage}
        </Row>
        <Row icon={Phone} label="Emergency">
          <span className="flex flex-wrap gap-2">
            {essentials.emergency.map((n) => (
              <a
                key={`${n.label}-${n.number}`}
                href={`tel:${n.number}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-clay-soft px-3 font-semibold text-clay"
              >
                {n.label} {n.number}
              </a>
            ))}
          </span>
        </Row>
        <Row icon={Clock} label="Time">
          {difference ?? "—"}
          {essentials.multipleTimeZones && (
            <span className="text-muted-foreground"> · varies by city</span>
          )}
        </Row>
        <Row icon={Car} label="Roads and phones">
          Drives on the {essentials.drivesOn} · calling code {essentials.callingCode}
        </Row>
      </dl>
      <p className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
        <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>
          Double-check before you go. Checked {ESSENTIALS_CHECKED}; sources:{" "}
          {ESSENTIALS_SOURCES.map((s, i) => (
            <span key={s.url}>
              {i > 0 && ", "}
              <ExternalLink
                href={s.url}
                variant="plain"
                className="inline min-h-0 text-xs underline [&>svg]:inline [&>svg]:size-3 [&>svg]:align-[-1px]"
              >
                {s.label}
              </ExternalLink>
            </span>
          ))}
          .
        </span>
      </p>
    </section>
  );
}
