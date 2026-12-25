import type { ArrivalForm } from "@/lib/arrival-forms";

export const SC: ArrivalForm = {
  countryCode: "SC",
  need: "other",
  other: "Authorisation needed",
  name: "Seychelles Travel Authorisation",
  url: "https://seychelles.govtas.com/",
  runBy: "Travizory",
  app: {
    name: "Seychelles travel authorisation (App Store)",
    url: "https://apps.apple.com/us/app/id1491477020",
  },
  summary:
    "Every visitor needs a travel authorisation before arriving in Seychelles. Each person needs their own, children included.",
  window: "Up to 30 days before you arrive",
  opensDaysBefore: 30,
  fee: "About EUR 12 per person for the standard service, as reported in January 2026. Faster service costs more.",
  youGet: "A travel authorisation by email. Show it at check-in and when you arrive.",
  entry: "No visa. You get a free visitor's permit when you arrive.",
  tips: [
    "The address doesn't end like a government site, but the page is headed Official Government Website.",
    "Some sites charge far more than about EUR 12. Apply only on the official site or app.",
    "If you were in DR Congo in the last 21 days, there are limits because of Ebola.",
  ],
  unconfirmed:
    "the exact fee, which you see only while you apply, and how many days a Malaysian can stay. We haven't seen the questions on the form.",
  sources: [
    { label: "Seychelles Travel Authorisation", url: "https://seychelles.govtas.com/" },
    {
      label: "GOV.UK: Seychelles entry requirements",
      url: "https://www.gov.uk/foreign-travel-advice/seychelles/entry-requirements",
    },
    {
      label: "Inside Seychelles: the fee",
      url: "https://www.insideseychelles.com/increase-in-travel-authorisation-fee/",
    },
  ],
};
