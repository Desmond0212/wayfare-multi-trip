import type { ArrivalForm } from "@/lib/arrival-forms";

export const US: ArrivalForm = {
  countryCode: "US",
  need: "permit",
  name: null,
  url: null,
  summary:
    "There's no arrival card to fill in for a flight: the arrival record, called the I-94, is made automatically.",
  entry: "Visa needed. The border officer decides how long you can stay.",
  tips: [
    "The visa takes four steps: send the DS-160 form online and print the confirmation page, pay the fee, book the interview, then go to the US Embassy in Kuala Lumpur.",
    "Choose Kuala Lumpur as the place where you apply. The DS-160 closes after 20 minutes without typing, so save often and write down your Application ID.",
    "To pay and book, start at ustraveldocs.com/my, run by a company that works for the embassy. It sends you to usvisascheduling.com, where you make a profile.",
    "If your last visitor visa is still valid or ended in the past 12 months, and you were 18 or older when you got it, you may be able to renew it without an interview.",
    "After the interview, a visa usually takes 4 to 5 working days.",
    "Don't pay for an ESTA. Malaysian passports can't use it.",
    "If you arrive by land, you can ask for the I-94 in advance in the CBP Link app or on the I-94 site.",
  ],
  unconfirmed:
    "whether the extra USD 250 fee, called the visa integrity fee, has started. It's in US law, but we found no official notice. The DS-160 site blocks automatic checks, so we couldn't open it ourselves; the embassy links to that address. For a passport with one name line, the form is said to want the whole name under Surname and FNU under Given Names, so check this on the form itself.",
  sources: [
    { label: "US Embassy, Kuala Lumpur: visas", url: "https://my.usembassy.gov/visas/" },
    {
      label: "US Embassy, Kuala Lumpur: steps",
      url: "https://my.usembassy.gov/visas/important-visa-information/",
    },
    { label: "US visa appointment site for Malaysia", url: "https://www.ustraveldocs.com/my/en/" },
    {
      label: "US State Department: visitor visa",
      url: "https://travel.state.gov/content/travel/en/us-visas/tourism-visit/visitor.html",
    },
    {
      label: "US State Department: visas for Malaysians",
      url: "https://travel.state.gov/content/travel/en/us-visas/Visa-Reciprocity-and-Civil-Documents-by-Country/Malaysia.html",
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
