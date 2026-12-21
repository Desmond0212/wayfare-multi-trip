/**
 * Exchange rates from ExchangeRate-API's free Open Access endpoint (no key). Its terms ask for
 * a visible "Rates by Exchange Rate API" link. Rates update daily, so one fetch per base currency
 * per day is kept on the device; a traveller can also type their own rate.
 */

export const RATES_ATTRIBUTION_URL = "https://www.exchangerate-api.com";
const CACHE_PREFIX = "wayfare:rates:";
const MANUAL_KEY = "wayfare:manual-rates";

export interface RateTable {
  base: string;
  /** YYYY-MM-DD (UTC) the table was fetched. */
  fetchedOn: string;
  /** When the provider last updated the rates (ms), if it said. */
  updatedAt: number | null;
  rates: Record<string, number>;
}

function utcDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function readJson<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or blocked
  }
}

export function cachedRates(base: string): RateTable | null {
  return readJson<RateTable>(`${CACHE_PREFIX}${base}`);
}

/**
 * Today's table for `base`: from the device when already fetched today, otherwise from the
 * network. Offline, yesterday's (or older) table is returned so the converter still works.
 */
export async function getRates(
  base: string,
  fetchImpl: typeof fetch = fetch,
  now = new Date(),
): Promise<RateTable | null> {
  if (!/^[A-Z]{3}$/.test(base)) return null;
  const cached = cachedRates(base);
  if (cached && cached.fetchedOn === utcDay(now)) return cached;
  try {
    const response = await fetchImpl(`https://open.er-api.com/v6/latest/${base}`);
    if (!response.ok) throw new Error(String(response.status));
    const data = (await response.json()) as {
      result?: string;
      rates?: Record<string, number>;
      time_last_update_unix?: number;
    };
    if (data.result !== "success" || !data.rates) throw new Error("bad response");
    const table: RateTable = {
      base,
      fetchedOn: utcDay(now),
      updatedAt:
        typeof data.time_last_update_unix === "number" ? data.time_last_update_unix * 1000 : null,
      rates: data.rates,
    };
    writeJson(`${CACHE_PREFIX}${base}`, table);
    return table;
  } catch {
    return cached;
  }
}

/** A rate the traveller typed: 1 `from` = rate `to`. Saved on this device only. */
export function manualRate(from: string, to: string): number | null {
  const all = readJson<Record<string, number>>(MANUAL_KEY) ?? {};
  const value = all[`${from}>${to}`];
  return typeof value === "number" && value > 0 ? value : null;
}

export function setManualRate(from: string, to: string, rate: number | null) {
  const all = readJson<Record<string, number>>(MANUAL_KEY) ?? {};
  if (rate === null || !(rate > 0)) delete all[`${from}>${to}`];
  else all[`${from}>${to}`] = rate;
  writeJson(MANUAL_KEY, all);
}

/** Rounds to a sensible number of digits for display ("33.4", "0.0021", "25,931"). */
export function formatAmount(value: number, currency?: string): string {
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 0 : abs >= 1 ? 2 : 4;
  const text = value.toLocaleString("en", {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  });
  return currency ? `${text} ${currency}` : text;
}

export function convert(amount: number, rate: number): number {
  return amount * rate;
}
