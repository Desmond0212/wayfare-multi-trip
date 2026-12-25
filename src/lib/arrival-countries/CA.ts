import type { ArrivalForm } from "@/lib/arrival-forms";

export const CA: ArrivalForm = {
  countryCode: "CA",
  need: "optional",
  name: "Advance Declaration in ArriveCAN",
  url: "https://www.canada.ca/en/border-services-agency/services/arrivecan.html",
  also: {
    what: "Visitor visa or eTA",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/entry-requirements-country.html",
  },
  summary:
    "You must have a visitor visa or an eTA to enter Canada. This online customs declaration is extra, and it's your choice: without it, you answer the same questions at the airport kiosk or eGate.",
  window: "In the 72 hours before you arrive in Canada",
  opensDaysBefore: 3,
  fee: "Free. The eTA or visitor visa costs money.",
  youGet: "A confirmation on screen and by email, with a reference number.",
  entry: "You need a visitor visa, or an eTA (CAD 7) if you fly in and qualify for one.",
  tips: [
    "You can use an eTA only if you fly in, and you held a Canadian visitor visa in the last 10 years or hold a valid US non-immigrant visa. Everyone else, and anyone arriving by land or sea, needs a visitor visa.",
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
      label: "Government of Canada: eTA guide",
      url: "https://www.canada.ca/content/dam/ircc/documents/pdf/english/eta/english.pdf",
    },
  ],
};
