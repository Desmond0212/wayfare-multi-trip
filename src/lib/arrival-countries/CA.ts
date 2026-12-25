import type { ArrivalForm } from "@/lib/arrival-forms";

export const CA: ArrivalForm = {
  countryCode: "CA",
  need: "optional",
  name: "Advance Declaration in ArriveCAN",
  url: "https://www.canada.ca/en/border-services-agency/services/arrivecan.html",
  summary:
    "This online customs declaration is your choice: without it, you answer the same questions at the airport kiosk or eGate.",
  window: "In the 72 hours before you arrive in Canada",
  opensDaysBefore: 3,
  fee: "Free",
  youGet: "A confirmation on screen and by email, with a reference number.",
  entry: "You need an eTA or a visitor visa. Stays are normally up to 6 months.",
  tips: [
    "If you arrive by land or sea, even on a cruise, you need a visitor visa and not an eTA.",
    "Some sites charge more than CAD 7 for an eTA, or ask money for ArriveCAN. Don't use them.",
    "On the eTA form, put your whole name in the surname (last name) box, because a Malaysian passport has one name line.",
    "When you land, confirm your answers at a kiosk or eGate, where you can still change them. The declaration expires if you don't confirm it within 72 hours of sending it.",
    "It works at Vancouver, Toronto Pearson (Terminals 1 and 3), Montreal, Winnipeg, Halifax, Quebec City, Calgary, Ottawa, Edmonton and Billy Bishop Toronto City airports.",
    "You need an ArriveCAN account. The official page also links to the ArriveCAN app.",
  ],
  unconfirmed:
    "the questions themselves, because the form opens only with an account. We also don't know how many family members can share one declaration.",
  sources: [
    {
      label: "Canada Border Services Agency: ArriveCAN",
      url: "https://www.canada.ca/en/border-services-agency/services/arrivecan.html",
    },
    {
      label: "Canada Border Services Agency: Advance Declaration",
      url: "https://www.canada.ca/en/border-services-agency/services/arrivecan/declaration.html",
    },
    {
      label: "Government of Canada: the rule for Malaysians (May 2026)",
      url: "https://www.canada.ca/en/immigration-refugees-citizenship/news/2026/05/canada-strengthens-indopacific-ties-through-changes-to-visa-requirements-for-eligible-travellers-from-indonesia-and-malaysia.html",
    },
    {
      label: "Government of Canada: visitor visa",
      url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/apply-visitor-visa.html",
    },
    {
      label: "Government of Canada: fingerprints",
      url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/biometrics/where-to-give.html",
    },
    {
      label: "Government of Canada: processing times",
      url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/application/check-processing-times.html",
    },
    {
      label: "Government of Canada: eTA guide",
      url: "https://www.canada.ca/content/dam/ircc/documents/pdf/english/eta/english.pdf",
    },
  ],
};
