import type { ArrivalForm } from "@/lib/arrival-forms";

export const GB: ArrivalForm = {
  countryCode: "GB",
  need: "permit",
  name: null,
  url: null,
  summary:
    "The ETA is all you need for a holiday. We found no arrival card to fill in, and there's nothing to print: the ETA is linked to your passport.",
  entry: "No visa for visits of up to 6 months, with an ETA.",
  tips: [
    "Wait for the email that says you have an ETA before you travel, and use the same passport.",
    "You can apply for other people, for example your children. Use the online form for someone who isn't with you.",
    "If you only change planes in the UK, you still need an ETA when you pass through UK passport control.",
    "You also need the ETA when you come from Ireland. From 5 January 2027, you aren't allowed to stay in the UK if you come without it.",
    "The Malaysian Embassy in Paris says a Malaysian Emergency Travel Document isn't accepted for the ETA.",
    "Some sites charge more than GBP 20. Apply on GOV.UK or in the UK ETA app.",
  ],
  unconfirmed:
    "that there is no UK arrival card on top of the ETA. GOV.UK mentions none, but doesn't say so outright. We also don't know the oldest iPhone the app works on: GOV.UK says iOS 16, the App Store says iOS 18.",
  sources: [
    { label: "GOV.UK: ETA", url: "https://www.gov.uk/eta" },
    { label: "GOV.UK: apply for an ETA", url: "https://www.gov.uk/eta/apply" },
    {
      label: "GOV.UK: who can get an ETA",
      url: "https://www.gov.uk/guidance/check-when-you-can-get-an-electronic-travel-authorisation-eta",
    },
    {
      label: "UK Home Office: ETA factsheet",
      url: "https://homeofficemedia.blog.gov.uk/electronic-travel-authorisation-eta-factsheet-april-2026/",
    },
    {
      label: "UK Home Office: travel from Ireland (PDF)",
      url: "https://assets.publishing.service.gov.uk/media/69d5237e85ac94fabd46252c/Common_travel_area.pdf",
    },
    {
      label: "Embassy of Malaysia, Paris",
      url: "https://www.kln.gov.my/web/fra_paris/requirement_malaysians",
    },
  ],
};
