import type { ArrivalForm } from "@/lib/arrival-forms";

const FRONT = "Front of card";
const NOT_CITIZEN = "Front of card: if you are NOT an Australian citizen";
const BRINGING = "Are you bringing into Australia";
const FRONT_END = "Front of card: where you have been, and your signature";
const CONTACT = "Back of card: your contact details in Australia";
const EMERGENCY = "Back of card: emergency contact details (family or friend)";
const BACK = "Back of card";
const PART = "Back of card: answer A or B or C";
const PART_B = "Back of card: Part B";

export const AU: ArrivalForm = {
  countryCode: "AU",
  need: "paper",
  name: "Incoming Passenger Card",
  url: "https://www.abf.gov.au/entering-and-leaving-australia/crossing-the-border/at-the-border/incoming-passenger-card-(ipc)",
  also: { what: "ETA", url: "https://malaysia.highcommission.gov.au/klpr/ETA.html" },
  summary:
    "Everyone arriving in Australia fills in this paper card and hands it to the officer with their passport. You also need an ETA before you travel, from the AustralianETA app only.",
  window: "You get the card on the plane or ship, or in the arrival terminal",
  opensDaysBefore: null,
  fee: "Free. The ETA you also need costs AUD 20.",
  entry:
    "You need an ETA (Electronic Travel Authority, subclass 601): AUD 20, for stays of up to 3 months each visit.",
  tips: [
    "Get the ETA in the AustralianETA app before you travel. Every traveller needs their own, babies included, and it lasts up to one year or until your passport ends.",
    "Bring a pen. Fill in the card in English with blue or black ink, one card each; parents do it for children.",
    "If you aren't sure about a question, mark Yes: the card itself says so. If you make a mistake, correct it before you hand it in, or ask for a new card.",
    "The official site has a sample card in Malay that helps you understand the questions. The link is at the bottom of this page.",
    "Don't fill in the online declaration form unless you land at Western Sydney International Airport. The official page says not to use it for any other airport.",
    "With the Qantas app you can do a digital one instead, up to 72 hours before you land in Brisbane, Sydney, Melbourne, Perth, Adelaide or the Gold Coast. The government plans it for all airports in 2027, so check the official page before you go.",
  ],
  sampleStay: {
    arriveDate: "2027-05-01",
    leaveDate: "2027-05-09",
    flightIn: "MH129",
    boardedAt: "MALAYSIA",
    stayAddress: "EXAMPLE HOTEL, 100 COLLINS STREET, MELBOURNE, VIC",
  },
  fields: [
    {
      id: "familyName",
      label: "Family/surname",
      section: FRONT,
      perPerson: true,
      noRule: true,
      sample: "BINTI AHMAD",
      answer: "As shown on your ETA",
      meaning:
        "Usually BIN or BINTI and your father's name (BINTI AHMAD), a Chinese family name (TAN), or the father's name for an Indian name.",
    },
    {
      id: "firstName",
      label: "Given names",
      section: FRONT,
      perPerson: true,
      noRule: true,
      sample: "NUR AISYAH",
      answer: "As shown on your ETA",
      meaning:
        "Usually your own name: NUR AISYAH for NUR AISYAH BINTI AHMAD, or WEI MING for TAN WEI MING.",
    },
    {
      id: "passportNumber",
      label: "Passport number",
      section: FRONT,
      detail: "passportNumber",
      answer: "The passport linked to your ETA",
    },
    {
      id: "flightIn",
      label: "Flight number or name of ship",
      section: FRONT,
      detail: "flightIn",
      answer: "The flight number on your boarding pass",
      meaning: "If you changed planes on the way, it's your last flight.",
    },
    {
      id: "stayAddress",
      label: "Intended address in Australia (and State)",
      section: FRONT,
      detail: "stayAddress",
      answer: "Your first hotel or host's address, and the state",
      meaning: "Add the short name of the state, for example VIC for Melbourne.",
    },
    {
      id: "liveNext12Months",
      label: "Do you intend to live in Australia for the next 12 months?",
      section: FRONT,
      perPerson: true,
      preset: "No",
      options: ["Yes", "No"],
      answer: "No, if you're a tourist",
      meaning: "Whether you're moving there.",
    },
    {
      id: "tuberculosis",
      label: "Do you have tuberculosis?",
      section: NOT_CITIZEN,
      kind: "declaration",
      answer: "NO, if you don't have it",
      meaning: "Tuberculosis is also called TB. The question is whether you have it now.",
    },
    {
      id: "convictions",
      label: "Do you have any criminal conviction/s?",
      section: NOT_CITIZEN,
      kind: "declaration",
      answer: "NO, if you have none in any country",
      meaning: "Any conviction counts, in any country. Give the same answer as in your ETA.",
    },
    {
      id: "bringRestricted",
      label:
        "1. Goods that may be prohibited or subject to restrictions, such as medicines, steroids, illegal pornography, firearms, weapons or illicit drugs?",
      section: BRINGING,
      kind: "declaration",
      answer: "YES, if you carry any medicine or anything else on this list",
      meaning: "Ordinary medicine counts. Show it if the officer asks.",
    },
    {
      id: "bringAlcoholTobacco",
      label:
        "2. More than 2250mL of alcoholic beverages or 25 cigarettes or 25g of tobacco products?",
      section: BRINGING,
      kind: "declaration",
      answer: "YES, if you're over any one of these limits",
      watch: "A duty-free carton of cigarettes is far over the limit.",
    },
    {
      id: "bringNewGoods",
      label:
        "3. Goods obtained overseas or purchased duty and/or tax free in Australia with a combined total price of more than AUD$900, including gifts?",
      section: BRINGING,
      kind: "declaration",
      answer: "NO, if they cost AUD 900 or less in total",
      meaning: "New things and gifts, added together.",
    },
    {
      id: "bringBusinessGoods",
      label: "4. Goods/samples for business/commercial use?",
      section: BRINGING,
      kind: "declaration",
      answer: "NO, if you carry nothing for business",
      meaning: "Things to sell, or samples.",
    },
    {
      id: "bringCash",
      label: "5. AUD$10,000 or more in Australian or foreign currency equivalent?",
      section: BRINGING,
      kind: "declaration",
      answer: "NO, if all your cash is worth less than that",
      meaning: "Cash in any currency counts.",
    },
    {
      id: "bringFood",
      label: "6. Meat, poultry, fish, seafood, eggs, dairy, fruit, vegetables?",
      section: BRINGING,
      kind: "declaration",
      answer: "YES, if you carry any of these",
      meaning:
        "Fresh or prepared food of these kinds, such as dried anchovies, serunding or bak kwa.",
      watch: "Don't forget snacks, or food you kept from the plane.",
    },
    {
      id: "bringPlants",
      label:
        "7. Grains, seeds, bulbs, straw, nuts, plants, parts of plants, traditional medicines or herbs, wooden articles?",
      section: BRINGING,
      kind: "declaration",
      answer: "YES, if you carry any of these",
      meaning: "Nuts, jamu, Chinese herbs and wooden souvenirs count.",
    },
    {
      id: "bringAnimals",
      label:
        "8. Animals, parts of animals, animal products including equipment, pet food, eggs, biologicals, specimens, birds, fish, insects, shells, bee products?",
      section: BRINGING,
      kind: "declaration",
      answer: "YES, if you carry any of these",
      meaning: "Honey, bird's nest and shells count.",
    },
    {
      id: "bringSoil",
      label:
        "9. Soil, items with soil attached or used in freshwater areas e.g. sports/recreational equipment, shoes?",
      section: BRINGING,
      kind: "declaration",
      answer: "YES, if your shoes or gear have soil on them or were used in rivers or lakes",
      meaning: "Clean them before you pack.",
    },
    {
      id: "farmsWilderness",
      label:
        "10. Have you been in contact with farms, farm animals, wilderness areas or freshwater streams/lakes etc in the past 30 days?",
      section: FRONT_END,
      kind: "declaration",
      answer: "YES, if you were in any of these places. NO, if you weren't",
      meaning: "A jungle trek or a farm visit counts.",
    },
    {
      id: "africaAmericas",
      label: "11. Were you in Africa, South/Central America or the Caribbean in the last 6 days?",
      section: FRONT_END,
      kind: "declaration",
      answer: "NO, if you came only from Malaysia",
      meaning: "They ask this to check for yellow fever.",
    },
    {
      id: "signature",
      label: "YOUR SIGNATURE (Day / Month / Year)",
      section: FRONT_END,
      kind: "skip",
      answer: "Sign as in your passport, and write the date you arrive",
    },
    {
      id: "phone",
      label: "Phone",
      section: CONTACT,
      detail: "phone",
      write: "phonePlus",
      answer: "A number that works in Australia, with +60 if it's Malaysian",
    },
    {
      id: "email",
      label: "E-mail OR Address",
      section: CONTACT,
      detail: "email",
      answer: "Your email, or your hotel's address",
      meaning: "How to reach you while you're in Australia.",
    },
    {
      id: "emergencyContact",
      label: "Name, E-mail, Phone OR Mail address",
      section: EMERGENCY,
      perPerson: true,
      sample: "TAN WEI MING, weiming@example.com",
      answer: "A family member or friend who isn't on the same trip",
      meaning: "Someone to call in an emergency: their name, and how to reach them.",
    },
    {
      id: "boardedAt",
      label: "In which country did you board this flight or ship?",
      section: BACK,
      detail: "boardedAt",
      answer: "MALAYSIA, if you fly direct",
      meaning:
        "Where your last flight started. If you changed planes in Singapore, it's SINGAPORE.",
    },
    {
      id: "occupation",
      label: "What is your usual occupation?",
      section: BACK,
      detail: "occupation",
      answer: "A short job title, in English",
    },
    {
      id: "nationality",
      label: "Nationality as shown on passport",
      section: BACK,
      detail: "nationality",
      preset: "MY",
      sample: "MALAYSIAN",
      answer: "MALAYSIAN",
    },
    {
      id: "birthDate",
      label: "Date of birth",
      section: BACK,
      detail: "birthDate",
      answer: "Day, month, then year, as in your passport",
    },
    {
      id: "visitorType",
      label:
        "A Migrating permanently to Australia / B Visitor or temporary entrant / C Resident returning to Australia",
      section: PART,
      perPerson: true,
      preset: "B Visitor or temporary entrant",
      options: [
        "A Migrating permanently to Australia",
        "B Visitor or temporary entrant",
        "C Resident returning to Australia",
      ],
      answer: "B, if you're a tourist",
      meaning: "Mark one letter, then answer only the questions in that part.",
    },
    {
      id: "stayLength",
      label: "Your intended length of stay in Australia",
      section: PART_B,
      sample: "8 DAYS",
      answer: "The number of days, in the Days boxes, for a short trip",
    },
    {
      id: "homeCountry",
      label: "Your country of residence",
      section: PART_B,
      detail: "homeCountry",
      preset: "MY",
      answer: "MALAYSIA, if you live there",
    },
    {
      id: "purpose",
      label: "Your main reason for travel",
      section: PART_B,
      preset: "Holiday",
      options: [
        "Convention/conference",
        "Business",
        "Visiting friends or relatives",
        "Employment",
        "Education",
        "Exhibition",
        "Holiday",
        "Other",
      ],
      answer: "Holiday",
      watch: "Mark one only.",
    },
  ],
  unconfirmed:
    "the questions come from an official sample card dated July 2019, so the card you're given may differ. We haven't read the questions in the digital version.",
  sources: [
    {
      label: "Australian Border Force (passenger card)",
      url: "https://www.abf.gov.au/entering-and-leaving-australia/crossing-the-border/at-the-border/incoming-passenger-card-(ipc)",
    },
    {
      label: "Sample card in English",
      url: "https://www.abf.gov.au/entering-leaving-australia/files/ipc-sample-english.pdf",
    },
    {
      label: "Sample card in Malay",
      url: "https://www.abf.gov.au/entering-leaving-australia/files/ipc-sample-malay.pdf",
    },
    {
      label: "Australian Border Force (digital declaration)",
      url: "https://www.abf.gov.au/entering-and-leaving-australia/australia-travel-declaration",
    },
    {
      label: "Australian High Commission, Kuala Lumpur (ETA)",
      url: "https://malaysia.highcommission.gov.au/klpr/ETA.html",
    },
  ],
};
