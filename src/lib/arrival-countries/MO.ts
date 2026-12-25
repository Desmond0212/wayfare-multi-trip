import type { ArrivalForm } from "@/lib/arrival-forms";

export const MO: ArrivalForm = {
  countryCode: "MO",
  need: "none",
  name: null,
  url: "https://www.gov.mo/en/services/ps-1474/",
  summary: "There's no arrival card. Macau stopped using one on 10 July 2013.",
  opensDaysBefore: null,
  youGet:
    "A small printed slip showing how long you may stay. Keep it with your passport until you leave.",
  entry:
    "No visa for up to 30 days. Your passport must be valid for at least 90 days beyond your planned stay.",
  tips: [
    "If you lose the slip, ask the Public Security Police Force for a new one.",
    "You can use the automatic gates if you're 7 or older, at least 1.2 m tall and your passport is valid for more than 90 days. Anyone aged 7 to 17 must register with a parent or guardian.",
    "If you carry MOP 120,000 or more in cash or similar, declare it at the customs Red Channel.",
    "If you go on to mainland China, you need the China arrival card for that part of the trip.",
    "Don't pay any site for a Macau arrival card. There is no such card.",
  ],
  unconfirmed:
    "whether the cash limit has changed since the government notice of 2017. The 30 days come from the 2025 yearbook, and we found no newer one.",
  sources: [
    {
      label: "Macao Government (entering Macau)",
      url: "https://www.gov.mo/en/services/ps-1474/",
    },
    {
      label: "Macao Government (questions and answers)",
      url: "https://www.gov.mo/en/services/ps-1474/faqs/",
    },
    {
      label: "Macao Yearbook 2025 (30-day stay)",
      url: "https://yearbook.gcs.gov.mo/yearbook_pdf/2025/myb2025eAP10.pdf",
    },
    {
      label: "Macao Government notice (cash, 2017)",
      url: "https://www.gcs.gov.mo/news/detail/en/N17FLUxlDL",
    },
  ],
};
