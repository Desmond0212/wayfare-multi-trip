import type { ArrivalForm } from "@/lib/arrival-forms";

export const NP: ArrivalForm = {
  countryCode: "NP",
  need: "other",
  other: "Visa needed",
  name: "Nepal tourist visa online application (visa on arrival or eTA visa)",
  url: "https://nepaliport-new.immigration.gov.np/",
  summary:
    "Malaysians need a tourist visa, children included. You can get an eTA visa online before you travel, or fill in the form online and buy the visa when you arrive.",
  window:
    "Before you travel for the eTA visa. The form for a visa on arrival can be filled in up to 15 days before.",
  opensDaysBefore: 15,
  fee: "USD 30 for 15 days, USD 50 for 30 days or USD 125 for 90 days, not refundable.",
  youGet:
    "The eTA visa comes by email, so print it. For a visa on arrival, show the form receipt at the airport and pay there.",
  entry: "Visa needed, for 15, 30 or 90 days. You can get it on arrival.",
  tips: [
    "Your passport must have at least 6 months left.",
    "Bring a passport photo with a white background.",
    "Carry US dollars in cash to pay for a visa on arrival. Declare cash above USD 5,000.",
    "Children under 10 don't pay for stays of up to 30 days, but they still need a visa.",
    "Use the visa within 6 months of the day it's issued.",
    "Agents may charge extra for this form. You can fill it in yourself on the official site.",
  ],
  unconfirmed:
    "how long the eTA visa takes, and whether there's a card fee. News reports say 72 hours and 3.5%. We haven't seen the questions on the form.",
  sources: [
    {
      label: "Nepal immigration: online application",
      url: "https://nepaliport-new.immigration.gov.np/",
    },
    {
      label: "Nepal Department of Immigration: eTA visa",
      url: "https://immigration.gov.np/eta-visa-nepal",
    },
    {
      label: "GOV.UK: Nepal entry requirements",
      url: "https://www.gov.uk/foreign-travel-advice/nepal/entry-requirements",
    },
  ],
};
