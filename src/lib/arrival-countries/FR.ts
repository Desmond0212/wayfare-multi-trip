import type { ArrivalForm } from "@/lib/arrival-forms";

export const FR: ArrivalForm = {
  countryCode: "FR",
  need: "none",
  name: null,
  url: "https://travel-europe.europa.eu/en/ees",
  summary:
    "France has no arrival card. When you enter the Schengen area, passport control records you in the EU Entry/Exit System (EES), with your fingerprints and a photo.",
  window: "At the border. There's nothing to send before you travel.",
  opensDaysBefore: null,
  fee: "Free",
  entry: "No visa for up to 90 days in any 180 days, counted across the whole Schengen area.",
  tips: [
    "It's done in the first Schengen country you enter. If you change planes in Frankfurt or Amsterdam, it's done there, so allow extra time for the connection.",
    "France checks passports at its borders with neighbouring countries until 30 April 2027, so keep your passport with you on trains too.",
    "ETIAS, a new EU travel permit, hasn't started and nobody can apply yet, so don't pay anyone for it now. The EU plans it for April to June 2027, with a fee of EUR 20.",
  ],
  unconfirmed: "the exact day ETIAS starts. The EU hasn't announced one yet.",
  sources: [
    { label: "EU Entry/Exit System", url: "https://travel-europe.europa.eu/en/ees" },
    {
      label: "European Commission (EES)",
      url: "https://home-affairs.ec.europa.eu/news/entryexit-system-ees-fully-operational-2026-04-10_en",
    },
    {
      label: "EU visa rules (Malaysia is in Annex II)",
      url: "https://home-affairs.ec.europa.eu/system/files/2020-05/regulation-2018-1806.pdf",
    },
    { label: "EU: ETIAS", url: "https://travel-europe.europa.eu/en/etias" },
    {
      label: "European Commission (ETIAS plan)",
      url: "https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX%3A52026DC0682",
    },
  ],
};
