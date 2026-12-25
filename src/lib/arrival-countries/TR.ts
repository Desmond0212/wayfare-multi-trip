import type { ArrivalForm } from "@/lib/arrival-forms";

export const TR: ArrivalForm = {
  countryCode: "TR",
  need: "none",
  name: null,
  url: "https://www.mfa.gov.tr/visa-information-for-foreigners.en.mfa",
  summary:
    "We found no arrival card for Malaysians on holiday in Türkiye. Your passport is checked or stamped at the border.",
  window: "Nothing to send before you travel",
  opensDaysBefore: null,
  entry: "No visa for a holiday of up to 90 days.",
  tips: [
    "You don't need the Turkish e-Visa for a holiday of up to 90 days, so don't pay a site that sells you one.",
    "Your passport must stay valid for more than 60 days after your stay ends. For a full 90-day stay, that's more than 150 days from the day you arrive.",
  ],
  unconfirmed: "no official page says outright that there's no arrival card. We just found none.",
  sources: [
    {
      label: "Turkish Ministry of Foreign Affairs (visas)",
      url: "https://www.mfa.gov.tr/visa-information-for-foreigners.en.mfa",
    },
    {
      label: "Embassy of Malaysia, Ankara",
      url: "https://www.kln.gov.my/web/tur_ankara/requirement_malaysians",
    },
  ],
};
