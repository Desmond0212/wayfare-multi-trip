import type { ArrivalForm } from "@/lib/arrival-forms";

export const MM: ArrivalForm = {
  countryCode: "MM",
  need: "paper",
  name: null,
  url: "https://evisa.moip.gov.mm",
  summary:
    "We found no online arrival card for Myanmar. If you're given a paper card on the plane or at the airport, fill it in there.",
  opensDaysBefore: null,
  entry:
    "No visa for up to 14 days, through designated entry points. For a longer stay, get a visa first.",
  tips: [
    "The link here is Myanmar's official eVisa site. It has no arrival card, and you only need it to stay more than 14 days.",
    "Don't pay for a Myanmar Digital Arrival Card. A private site sells one, but we found no official card of that name.",
    "Carry printed proof of health insurance. The Malaysian Embassy says you must show it on arrival.",
    "Read the Malaysian travel advisory before you book. Many regions are unsafe or need permission.",
    "Register your trip with the Malaysian Embassy in Yangon, at ekonsular.kln.gov.my or by email to mwyangon@kln.gov.my.",
    "Bring clean US dollar notes without creases. UK travel advice says to declare more than US$10,000 in cash, and any gold, gems or jewellery.",
  ],
  unconfirmed:
    "whether paper cards are still handed out, and what they ask. The 14 days come from the Malaysian Embassy: Myanmar's own site doesn't list Malaysia. We didn't find the full list of designated entry points, so ask the embassy about yours.",
  sources: [
    {
      label: "Embassy of Malaysia, Yangon (14-day stay)",
      url: "https://www.kln.gov.my/web/mmr_yangon/post/visa-exemption-for-malaysian-passport-holders",
    },
    { label: "Myanmar eVisa", url: "https://evisa.moip.gov.mm" },
    {
      label: "UK travel advice for Myanmar",
      url: "https://www.gov.uk/foreign-travel-advice/myanmar/entry-requirements",
    },
  ],
};
