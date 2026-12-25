import type { ArrivalForm } from "@/lib/arrival-forms";

export const GB: ArrivalForm = {
  countryCode: "GB",
  need: "other",
  other: "ETA needed",
  name: "UK Electronic Travel Authorisation (ETA)",
  url: "https://www.gov.uk/eta",
  app: { name: "UK ETA (App Store)", url: "https://apps.apple.com/us/app/uk-eta/id6444912481" },
  summary:
    "Malaysians need an ETA to visit the UK without a visa. Everyone needs their own, babies and children included.",
  window:
    "Before you travel. A decision usually comes within a day, but can take up to 3 working days.",
  opensDaysBefore: null,
  fee: "GBP 20 per person, not refundable.",
  youGet: "A decision by email, linked to your passport. Nothing to print.",
  entry: "No visa for visits of up to 6 months, with an ETA.",
  tips: [
    "Travel with the same passport you used for the ETA.",
    "You can apply for other people, for example your children.",
    "If you only change planes in the UK, you still need an ETA when you pass through UK passport control.",
    "The Malaysian Embassy in Paris says a Malaysian Emergency Travel Document isn't accepted for the ETA.",
    "Some sites charge more than GBP 20. Apply on GOV.UK or in the UK ETA app.",
  ],
  unconfirmed:
    "that there is no UK arrival card on top of the ETA. GOV.UK mentions none, but doesn't say so outright. We also couldn't confirm that an ETA lasts 2 years, or until the passport ends.",
  sources: [
    { label: "GOV.UK: apply for an ETA", url: "https://www.gov.uk/eta" },
    {
      label: "GOV.UK: who can get an ETA",
      url: "https://www.gov.uk/guidance/check-when-you-can-get-an-electronic-travel-authorisation-eta",
    },
    {
      label: "Embassy of Malaysia, Paris",
      url: "https://www.kln.gov.my/web/fra_paris/requirement_malaysians",
    },
  ],
};
