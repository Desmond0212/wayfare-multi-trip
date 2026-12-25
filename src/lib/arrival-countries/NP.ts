import type { ArrivalForm } from "@/lib/arrival-forms";

export const NP: ArrivalForm = {
  countryCode: "NP",
  need: "optional",
  status: "Airport form: optional",
  name: "Online form for a visa on arrival",
  url: "https://nepaliport-new.immigration.gov.np/on-arrival/IO01",
  summary:
    "Only if you get your visa at Kathmandu airport instead of applying for it first. Filling it in at home saves you doing it at a machine in the airport.",
  window: "In the last 15 days before you land",
  opensDaysBefore: 15,
  fee: "You pay for the visa itself, at the airport or online.",
  youGet: "A receipt with a barcode. Print it and show it at the airport.",
  entry: "Visa needed, for 15, 30 or 90 days. You can get it on arrival.",
  tips: [
    "For a visa on arrival, the official steps also ask for an Arrival Card. If you're handed one, fill it in with the same details.",
    "For the online visa, keep the Submission ID. If the approval email has no visa attached, open Digital Time Card on the same site and choose Print ETA.",
    "Carry US dollars in cash to pay for a visa on arrival. Declare cash above USD 5,000.",
    "Tourists can stay up to 150 days in a calendar year.",
    "Agents may charge extra for this form. You can fill it in yourself on the official site.",
  ],
  unconfirmed:
    "how long the online visa takes, because the official pages give no number of days, and whether people with the online visa fill in the Arrival Card too. We haven't seen all the questions on the form.",
  sources: [
    {
      label: "Nepal Department of Immigration: ETA Visa",
      url: "https://immigration.gov.np/eta-visa-nepal",
    },
    {
      label: "Nepal Department of Immigration: visa on arrival",
      url: "https://immigration.gov.np/visa-information",
    },
    {
      label: "Nepal Department of Immigration: paying online",
      url: "https://immigration.gov.np/user-manual-for-visa-fee-payment",
    },
    {
      label: "GOV.UK: Nepal entry requirements",
      url: "https://www.gov.uk/foreign-travel-advice/nepal/entry-requirements",
    },
    {
      label: "VisasNews: how long it took",
      url: "https://visasnews.com/en/nepal-visasnews-tested-the-new-eta-application-process/",
    },
  ],
};
