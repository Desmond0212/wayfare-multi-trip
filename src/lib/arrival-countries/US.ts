import type { ArrivalForm } from "@/lib/arrival-forms";

export const US: ArrivalForm = {
  countryCode: "US",
  need: "other",
  other: "Visa needed",
  name: "US visitor visa (B1/B2)",
  url: "https://my.usembassy.gov/visas/",
  summary:
    "Malaysians need a visitor visa, children included. There's no arrival card to fill in for a flight: the arrival record, called the I-94, is made automatically.",
  window: "Apply for the visa well ahead, because you need an interview.",
  opensDaysBefore: null,
  fee: "USD 185 per person for the visa application, not refundable.",
  entry: "Visa needed. The border officer decides how long you can stay.",
  tips: [
    "First fill in the DS-160 form online, one for each traveller, and print the confirmation page. Then pay the fee, book the interview and go to the embassy in Kuala Lumpur.",
    "For the interview, bring your passport, the DS-160 confirmation, the appointment letter and the fee receipt.",
    "Appointments are booked at ustraveldocs.com/my, run by a company that works for the embassy. Go there from the embassy's page.",
    "Don't pay for an ESTA. Malaysian passports can't use it.",
    "If you arrive by land, you can ask for the I-94 in advance in the CBP Link app or on the I-94 site.",
  ],
  unconfirmed:
    "whether an extra USD 250 visa integrity fee is being collected yet. It's in US law, but we found no official notice that it has started. For a passport with one name line, the visa form is said to want the whole name under Surname and FNU under Given Names, so check this on the form itself.",
  sources: [
    { label: "US Embassy, Kuala Lumpur: visas", url: "https://my.usembassy.gov/visas/" },
    {
      label: "US Embassy, Kuala Lumpur: steps",
      url: "https://my.usembassy.gov/visas/important-visa-information/",
    },
    {
      label: "US fee schedule",
      url: "https://www.ecfr.gov/current/title-22/chapter-I/subchapter-C/part-22/section-22.1",
    },
    {
      label: "US Customs and Border Protection: I-94",
      url: "https://www.cbp.gov/travel/international-visitors/i-94",
    },
    {
      label: "US Homeland Security: Visa Waiver countries",
      url: "https://www.dhs.gov/visa-waiver-program",
    },
  ],
};
