import { beforeEach, describe, expect, it, vi } from "vitest";
import { tripCurrencyFor } from "@/lib/countries";
import {
  cachedRates,
  convert,
  formatAmount,
  getRates,
  manualRate,
  setManualRate,
} from "@/lib/money";

const table = {
  result: "success",
  rates: { SGD: 1, JPY: 112.5 },
  time_last_update_unix: 1_800_000_000,
};
const day1 = new Date("2026-12-20T08:00:00Z");
const day2 = new Date("2026-12-21T08:00:00Z");

beforeEach(() => localStorage.clear());

describe("getRates", () => {
  it("fetches once per base currency per day", async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response(JSON.stringify(table)));
    const f = fetchImpl as unknown as typeof fetch;
    expect((await getRates("SGD", f, day1))?.rates["JPY"]).toBe(112.5);
    await getRates("SGD", f, day1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0]?.[0]).toBe("https://open.er-api.com/v6/latest/SGD");
    await getRates("SGD", f, day2);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("keeps the last table when offline", async () => {
    await getRates(
      "SGD",
      (async () => new Response(JSON.stringify(table))) as unknown as typeof fetch,
      day1,
    );
    const offline = vi.fn(async () => {
      throw new TypeError("offline");
    });
    const result = await getRates("SGD", offline as unknown as typeof fetch, day2);
    expect(result?.fetchedOn).toBe("2026-12-20");
    expect(result?.rates["JPY"]).toBe(112.5);
  });

  it("rejects bad answers and bad codes", async () => {
    const bad = vi.fn(async () => new Response(JSON.stringify({ result: "error" })));
    expect(await getRates("SGD", bad as unknown as typeof fetch, day1)).toBeNull();
    expect(cachedRates("SGD")).toBeNull();
    expect(await getRates("sgd!", bad as unknown as typeof fetch, day1)).toBeNull();
  });
});

describe("manual rates", () => {
  it("saves, reads and clears a rate per pair", () => {
    expect(manualRate("SGD", "JPY")).toBeNull();
    setManualRate("SGD", "JPY", 110);
    expect(manualRate("SGD", "JPY")).toBe(110);
    expect(manualRate("JPY", "SGD")).toBeNull();
    setManualRate("SGD", "JPY", null);
    expect(manualRate("SGD", "JPY")).toBeNull();
    setManualRate("SGD", "JPY", -3);
    expect(manualRate("SGD", "JPY")).toBeNull();
  });
});

describe("formatting", () => {
  it("converts and rounds sensibly", () => {
    expect(convert(10, 112.5)).toBe(1125);
    expect(formatAmount(1125, "JPY")).toBe("1,125 JPY");
    expect(formatAmount(33.456)).toBe("33.46");
    expect(formatAmount(0.002134)).toBe("0.0021");
  });
});

describe("tripCurrencyFor", () => {
  it("uses the trip's choice, then the country's own money, then nothing", () => {
    expect(tripCurrencyFor({ JP: "USD" }, "JP")).toBe("USD");
    expect(tripCurrencyFor({ JP: "USD" }, "KR")).toBe("KRW");
    expect(tripCurrencyFor(undefined, "JP")).toBe("JPY");
    expect(tripCurrencyFor({}, "ZZ")).toBeNull();
  });
});
