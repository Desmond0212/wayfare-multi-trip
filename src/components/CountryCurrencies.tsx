import { inputClass } from "@/components/more/ui";
import { countryName, currencyName, currencyOptions, flagEmoji } from "@/lib/countries";

/** One currency picker per country of a trip, in visiting order. */
export function CountryCurrencies({
  idPrefix,
  countries,
  currencyFor,
  onChange,
  disabled = false,
}: {
  idPrefix: string;
  countries: string[];
  /** The currency shown for a country (chosen, else the country's own), or null if unknown. */
  currencyFor: (countryCode: string) => string | null;
  onChange: (countryCode: string, currency: string) => void;
  disabled?: boolean;
}) {
  if (!countries.length) {
    return <p className="text-sm text-muted-foreground">Add a destination first.</p>;
  }
  const options = currencyOptions();
  return (
    <ul className="space-y-2">
      {countries.map((code) => {
        const value = currencyFor(code);
        const id = `${idPrefix}-currency-${code}`;
        return (
          <li key={code} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <label htmlFor={id} className="min-w-0 flex-1 basis-32 text-sm font-medium">
              <span aria-hidden>{flagEmoji(code)} </span>
              {countryName(code)}
            </label>
            <select
              id={id}
              value={value ?? ""}
              disabled={disabled}
              onChange={(e) => e.target.value && onChange(code, e.target.value)}
              className={`${inputClass} w-auto min-w-0 flex-1 basis-48`}
            >
              {!value && <option value="">Choose a currency…</option>}
              {(value && !options.includes(value) ? [value, ...options] : options).map((c) => (
                <option key={c} value={c}>
                  {c} · {currencyName(c)}
                </option>
              ))}
            </select>
          </li>
        );
      })}
    </ul>
  );
}
