import type { ArrivalForm } from "@/lib/arrival-forms";

export const MY: ArrivalForm = {
  countryCode: "MY",
  need: "none",
  name: "Malaysia Digital Arrival Card (MDAC)",
  url: "https://imigresen-online.imi.gov.my/mdac/main",
  app: {
    name: "MyNIISe (App Store)",
    url: "https://apps.apple.com/my/app/myniise/id6744350770",
  },
  summary:
    "Malaysians have nothing to fill in to come home. The Malaysia Digital Arrival Card (MDAC) is only for foreign citizens.",
  opensDaysBefore: 3,
  entry: "You need only your Malaysian passport.",
  tips: [
    "A foreign husband, wife, child or friend travelling with you must send their own MDAC within 3 days before arrival, unless they are on the exception list.",
    "From 1 January 2027 it also asks about health. Foreign visitors use the MyNIISe app (recommended) or the same web page as now.",
    "Singaporeans don't need it today, but they do from 1 January 2027.",
    "Malaysian permanent residents and long-term pass holders fill in only the health part from 1 January 2027.",
    "Cash worth more than USD 10,000 must be declared to customs, also by Malaysians.",
    "Fake MDAC sites are reported to charge foreign visitors up to US$80. Send friends only to the official links here.",
  ],
  unconfirmed:
    "no official page says in words that Malaysians are exempt, but every notice asks only foreign travellers. The change for Singaporeans comes from news reports quoting the border agency.",
  sources: [
    { label: "Immigration Department of Malaysia", url: "https://www.imi.gov.my/" },
    {
      label: "MDAC official page",
      url: "https://imigresen-online.imi.gov.my/mdac/main",
    },
    {
      label: "Immigration Department poster (from January 2027)",
      url: "https://www.imi.gov.my/wp-content/uploads/2026/12/MDAC-2-Options-v8.png",
    },
    {
      label: "Bernama (health part from 1 January)",
      url: "https://www.bernama.com/en/crime_courts/news.php?id=2648992",
    },
    {
      label: "AsiaOne (Singaporeans from 1 January)",
      url: "https://www.asiaone.com/singapore/malaysia-digital-arrival-card-requirement-singaporeans",
    },
  ],
};
