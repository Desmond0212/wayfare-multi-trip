import type { ArrivalForm } from "@/lib/arrival-forms";

export const SC: ArrivalForm = {
  countryCode: "SC",
  need: "permit",
  name: null,
  url: null,
  summary:
    "The travel authorisation replaces the old paper arrival cards. It asks the health and customs questions too.",
  entry: "No visa. You get a free visitor's permit when you arrive.",
  tips: [
    "Book your flights and every place you stay first, because the form asks for both.",
    "The address doesn't end like a government site, but the page is headed Official Government Website and the Foreign Ministry links to it.",
    "Pick the speed carefully. You can't change it after you send the form.",
    "Some sites charge far more. Apply only on the official site or app.",
    "If you were in DR Congo in the last 21 days, there are limits because of Ebola.",
  ],
  unconfirmed:
    "the exact total with bank charges, which you see only while you apply. A news report in January 2026 showed EUR 12.06 for the standard service. We also don't know how many days a Malaysian can stay.",
  sources: [
    {
      label: "Seychelles Travel Authorisation: questions and answers",
      url: "https://seychelles.govtas.com/en/pages/FAQS",
    },
    {
      label: "Seychelles Foreign Ministry",
      url: "https://mfa.gov.sc/travelling-to-seychelles/",
    },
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
