import type { ArrivalForm } from "@/lib/arrival-forms";

export const HK: ArrivalForm = {
  countryCode: "HK",
  need: "none",
  name: null,
  url: "https://www.immd.gov.hk/eng/services/visas/visit-transit/visit-visa-entry-permit.html",
  summary: "There's no arrival card. Hong Kong stopped asking visitors for one on 16 October 2024.",
  opensDaysBefore: null,
  entry: "No visa for up to 90 days.",
  tips: [
    "You need an onward or return ticket and enough money for your stay. Keep the ticket and your hotel booking handy in case you're asked.",
    "The ticket isn't needed if you're in transit to mainland China or Macau.",
    "If you carry more than HK$120,000 in cash or similar, declare it at the Red Channel. Hong Kong Customs has an online form you can fill in beforehand.",
    "If you go on to mainland China, you need the China arrival card for that part of the trip.",
    "Don't pay any site for a Hong Kong arrival card. The card no longer exists.",
  ],
  unconfirmed: "how long your passport must still be valid when you enter Hong Kong.",
  sources: [
    {
      label: "Hong Kong Immigration Department (visas)",
      url: "https://www.immd.gov.hk/eng/services/visas/visit-transit/visit-visa-entry-permit.html",
    },
    {
      label: "Hong Kong Immigration Department (no arrival card)",
      url: "https://www.immd.gov.hk/eng/press/press-releases/20250127.html",
    },
    {
      label: "Hong Kong Customs (cash)",
      url: "https://www.customs.gov.hk/en/passenger_clearance/instruments/index.html",
    },
  ],
};
