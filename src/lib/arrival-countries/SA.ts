import type { ArrivalForm } from "@/lib/arrival-forms";

export const SA: ArrivalForm = {
  countryCode: "SA",
  need: "permit",
  name: null,
  url: null,
  summary: "We found no arrival card to fill in besides the visa.",
  entry:
    "Visa needed. The official site says you can stay up to 90 days, in total if you enter more than once. Check the number of days on your own visa.",
  tips: [
    "To apply, press Apply Now on ksavisa.sa, make an account with your email and choose Malaysia as your nationality.",
    "Keep a copy of the visa on your phone and on paper.",
    "Under-18s must travel with a legal guardian.",
    "Around the Hajj season you can't enter or stay in Makkah with a tourist visa, so no Umrah then. For 2027 that's said to be from 8 April to 21 May.",
    "Around the Hajj, visitors have been stopped from flying to Jeddah, Madinah and Taif. Ask your airline before you book. Other airports stay open.",
    "Agents may charge extra. Apply on ksavisa.sa yourself.",
  ],
  unconfirmed:
    "that Malaysia is on the published e-Visa list, because we couldn't open it. The official visa finder offers it to Malaysians, so choose Malaysia there and check before you pay. We also don't know the final price with the insurance. An older rule lets you stay only one month on a single-entry visa.",
  sources: [
    { label: "KSA Visa: tourist visa details", url: "https://ksavisa.sa/visa/tourism/details" },
    {
      label: "Saudi Ministry of Foreign Affairs",
      url: "https://www.mofa.gov.sa/en/Pages/default.aspx",
    },
    {
      label: "Visit Saudi: visa rules",
      url: "https://www.visitsaudi.com/en/plan-your-trip/visa-regulations",
    },
    {
      label: "Saudi Ministry of Health: Umrah health rules (PDF)",
      url: "https://www.moh.gov.sa/en/HealthAwareness/Pilgrims-Health/Documents/Health-Regulations-Umrah-EN.pdf",
    },
    {
      label: "GOV.UK: Saudi Arabia entry requirements",
      url: "https://www.gov.uk/foreign-travel-advice/saudi-arabia/entry-requirements",
    },
  ],
};
