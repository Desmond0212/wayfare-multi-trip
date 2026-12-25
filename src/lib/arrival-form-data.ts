/**
 * Every country whose arrival rules have been checked: one file each in arrival-countries/,
 * picked up from there. A country without a file says "we haven't checked" on screen: never
 * add one from memory.
 */
import type { ArrivalForm } from "@/lib/arrival-forms";

/** The day every country was last checked against its government pages. */
export const ARRIVAL_CHECKED = "2026-12-25";

const files = import.meta.glob<Record<string, ArrivalForm>>("./arrival-countries/*.ts", {
  eager: true,
});

export const ARRIVAL_FORMS: Record<string, ArrivalForm> = Object.fromEntries(
  Object.values(files)
    .flatMap((file) => Object.values(file))
    .map((form) => [form.countryCode, form]),
);
