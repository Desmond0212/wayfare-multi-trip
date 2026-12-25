import type { ArrivalForm } from "@/lib/arrival-forms";

export const SA: ArrivalForm = {
  countryCode: "SA",
  need: "other",
  other: "Visa needed",
  name: "Saudi tourist e-Visa",
  url: "https://ksavisa.sa/",
  summary:
    "Malaysians need a visa to visit Saudi Arabia as a tourist, one for each person. We found no separate arrival card.",
  window: "Before you travel. The official site says it takes from 1 minute to 3 business days.",
  opensDaysBefore: null,
  fee: "USD 80 for the visa, plus two service fees of USD 10.5 each (not refundable) and the price of the insurance.",
  youGet: "An electronic visa. Keep a copy on your phone and on paper.",
  entry: "Visa needed. The tourist visa lets you stay for up to 90 days.",
  tips: [
    "Before you pay, choose Malaysia on ksavisa.sa to check that you can use the e-Visa.",
    "A single-entry visa is valid for 90 days. A multiple-entry visa is valid for 1 year.",
    "You can do Umrah on this visa, but not Hajj. Hajj needs a Hajj visa.",
    "Agents may charge extra. Apply on ksavisa.sa yourself.",
  ],
  unconfirmed:
    "that Malaysians can use the e-Visa, because we didn't see this on a Saudi government page. We also don't know the final price with the insurance.",
  sources: [
    { label: "Saudi visa platform (KSA Visa)", url: "https://ksavisa.sa/" },
    { label: "KSA Visa: tourist visa details", url: "https://ksavisa.sa/visa/tourism/details" },
    {
      label: "GOV.UK: Saudi Arabia entry requirements",
      url: "https://www.gov.uk/foreign-travel-advice/saudi-arabia/entry-requirements",
    },
  ],
};
