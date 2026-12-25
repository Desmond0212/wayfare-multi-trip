import type { ArrivalForm } from "@/lib/arrival-forms";

export const AE: ArrivalForm = {
  countryCode: "AE",
  need: "none",
  name: null,
  url: "https://www.mofa.gov.ae/en/visa-exemptions-for-non-citizen",
  summary:
    "We found no arrival card for Malaysian tourists, and nothing to send before you travel. You don't need a visa: entry is given at passport control.",
  opensDaysBefore: null,
  entry:
    "No visa. The Malaysian consulate in Dubai says 30 days on arrival, and you can enter more than once.",
  tips: [
    "Count your days. If you stay too long, you are charged at the airport when you leave.",
    "Some sites sell a UAE tourist visa to Malaysians. You don't need one for a short holiday.",
  ],
  unconfirmed:
    "that there is no arrival card, because no official page says so outright. The 30 days come from the Malaysian consulate, not from a UAE page.",
  sources: [
    {
      label: "UAE Ministry of Foreign Affairs: visa-free countries",
      url: "https://www.mofa.gov.ae/en/visa-exemptions-for-non-citizen",
    },
    {
      label: "Consulate General of Malaysia, Dubai",
      url: "https://www.kln.gov.my/web/are_dubai/requirement_malaysians",
    },
  ],
};
