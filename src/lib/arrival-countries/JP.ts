import type { ArrivalForm } from "@/lib/arrival-forms";

const YOU = "Your details";
const PASSPORT = "Passport details";
const BASIC = "Basic Information";
const VISA = "Check VISA details";
const TRIP = "Register Planned Entry/Return";
const STAY = "Address in Japan (Accommodation)";
const HEALTH = "Quarantine (Confirmation of Health Condition)";
const CARD = "Disembarkation Card For Foreigner";
const FAMILY = "Customs declaration: family";
const CUSTOMS_1 = "Customs declaration: question 1";
const CUSTOMS_2 = "Customs declaration: question 2";
const CUSTOMS_3 = "Customs declaration: question 3";
const CUSTOMS_GOODS = "Customs declaration: what you bring";
const SEND = "Confirm";

const YES_NO = ["Yes", "No"];

export const JP: ArrivalForm = {
  countryCode: "JP",
  need: "optional",
  status: "Online or on paper",
  name: "Visit Japan Web (disembarkation card and customs declaration)",
  url: "https://services.digital.go.jp/en/visit-japan-web/",
  summary:
    "Every foreign visitor must give Japan an arrival card and a customs declaration. You can do both online here before you land, or fill in the paper cards instead.",
  window: "Before you land, because you need the QR code at immigration and customs",
  opensDaysBefore: null,
  fee: "Free",
  youGet: "One QR code for both immigration and customs. A screenshot of it also works.",
  entry: "No visa for a holiday of up to 90 days, with an ordinary biometric passport.",
  tips: [
    "The start button on the official page opens www.vjw.digital.go.jp, where you fill everything in. You need a free account with an email address and a password.",
    "One account can hold you and up to 10 family members travelling with you. Everyone needs their own QR code, children included.",
    "You can change your answers until you use the QR code. After a change, show the new QR code.",
    "The service is planned to be closed on 20 January 2027, from 1:00 to 4:00 am Japan time. If you land around then, save a screenshot of the QR code first.",
    "It's a website, not an app. The government has warned that an app called Visit Japan Web Info isn't official.",
  ],
  dateFormat: "DD MMM YYYY",
  sampleStay: {
    arriveDate: "2027-05-01",
    leaveDate: "2027-05-07",
    flightIn: "MH88",
    boardedAt: "KUALA LUMPUR",
    stayName: "EXAMPLE HOTEL SHINJUKU",
    stayAddress: "1-2-3 EXAMPLE STREET",
    stayCity: "SHINJUKU KU",
    stayPostcode: "1600023",
    stayPhone: "03-0000-0000",
  },
  fields: [
    {
      id: "japanesePassport",
      label: "Do you have a passport issued by the Japanese government?",
      section: YOU,
      perPerson: true,
      preset: "No",
      options: YES_NO,
      answer: "No",
    },
    {
      id: "reentryPermit",
      label: "Do you live in Japan and will enter Japan with a (special) re-entry permission?",
      section: YOU,
      perPerson: true,
      preset: "No",
      options: YES_NO,
      answer: "No, for a tourist",
      meaning: "Whether you live in Japan and are coming home.",
    },
    {
      id: "taxFreeQr",
      label: "Will you use Tax-free QR Code?",
      section: YOU,
      perPerson: true,
      options: YES_NO,
      sample: "No",
      answer: "Yes only if you plan to shop tax-free. No is fine too",
      meaning:
        "A separate QR code for tax-free shopping. Yes needs a scan of your passport, and you can change your answer later. Since November 2026 tax-free shopping is a refund system, so read the tax-free section first.",
      watch: "A screenshot of the tax-free QR code isn't accepted.",
    },
    {
      id: "passportNumber",
      label: "Passport number",
      section: PASSPORT,
      detail: "passportNumber",
      answer: "The letter and digits in your passport, without spaces",
      watch: "Not your MyKad number.",
    },
    {
      id: "familyName",
      label: "Surname",
      section: PASSPORT,
      perPerson: true,
      write: "plain",
      sample: "BINTI AHMAD",
      answer: "Scan your passport first, then check what the form fills in",
      meaning:
        "Your family name. For a Chinese name it's the first word: TAN for TAN WEI MING. A Malaysian passport shows no surname for Malay and Indian names, and we found no Japanese government rule for them. The sample shows only one way to split the name. The box takes up to 39 characters: letters, numbers, commas, hyphens, full stops and spaces.",
      watch:
        "This box can't stay empty, and travel blogs disagree about what to type. If the form doesn't take your name, use the paper card.",
      noRule: true,
    },
    {
      id: "firstName",
      label: "Given name",
      section: PASSPORT,
      perPerson: true,
      write: "plain",
      sample: "NUR AISYAH",
      answer: "The rest of your name. Keep every word of it",
      meaning:
        "For TAN WEI MING it's WEI MING. For Malay and Indian names we found no Japanese government rule. A slash isn't accepted, so A/L becomes AL and A/P becomes AP.",
      watch: "Don't drop BIN, BINTI, A/L or A/P.",
      noRule: true,
    },
    {
      id: "nationality",
      label: "Nationality or citizenship",
      section: PASSPORT,
      detail: "nationality",
      preset: "MY",
      answer: "Malaysia",
      meaning: "The country that issued your passport.",
    },
    {
      id: "birthDate",
      label: "Date of birth",
      section: PASSPORT,
      detail: "birthDate",
      answer: "The same as in your passport",
      watch: "Check the order of the year, month and day on the screen.",
    },
    {
      id: "passportExpiry",
      label: "Date of expiry",
      section: PASSPORT,
      detail: "passportExpiry",
      answer: "The expiry date in your passport",
      meaning: "The form shows a warning if your passport has less than 6 months left.",
    },
    {
      id: "occupation",
      label: "Occupation",
      section: BASIC,
      detail: "occupation",
      answer: "Your job, in simple English",
      meaning: "You can skip it here, but the arrival card needs it later.",
    },
    {
      id: "homeCountry",
      label: "Home address: Country name",
      section: BASIC,
      detail: "homeCountry",
      preset: "MY",
      answer: "MALAYSIA, if you live there",
      meaning: "The country you live in now, even if it isn't your nationality.",
    },
    {
      id: "homeCity",
      label: "Home address: City name",
      section: BASIC,
      detail: "homeCity",
      answer: "The city or town you live in",
    },
    {
      id: "hasVisa",
      label: "Do you have a VISA to enter Japan?",
      section: VISA,
      perPerson: true,
      preset: "No",
      options: YES_NO,
      answer: "No, for a holiday of up to 90 days",
      watch: "Don't choose Yes because Malaysians are visa-free. Visa-free means you have no visa.",
    },
    {
      id: "tripName",
      label: "Trip name",
      section: TRIP,
      optional: true,
      sample: "TOKYO HOLIDAY",
      answer: "Anything you like, or leave it empty",
      meaning: "A name for this trip that only you see.",
    },
    {
      id: "arriveDate",
      label: "Planned arrival date in Japan",
      section: TRIP,
      detail: "arriveDate",
      answer: "The day you land in Japan",
      watch: "An overnight flight lands the day after it leaves. Don't swap the month and the day.",
    },
    {
      id: "flightIn",
      label: "Airline company name / Flight number (numbers only)",
      section: TRIP,
      detail: "flightIn",
      write: "flight",
      answer: "Pick the airline, then type only the digits",
      meaning:
        "The flight that lands in Japan. If two airlines share the flight, use the one that flies the plane. If your airline isn't in the list, choose ZZ: OTHER AIRLINE and type the flight in the next box.",
    },
    {
      id: "boardedAt",
      label: "Point of embarkation",
      section: TRIP,
      detail: "boardedAt",
      answer: "Kuala Lumpur, if you fly direct from there",
      meaning: "The city where you got on the flight that lands in Japan.",
      watch: "If you change planes in Singapore, it's Singapore, not your home city.",
    },
    {
      id: "postcode",
      label: "Postal code",
      section: STAY,
      optional: true,
      detail: "stayPostcode",
      answer: "Your hotel's 7-digit Japanese postcode",
      meaning: "It fills in the rest of the address for you.",
      watch: "Not your postcode in Malaysia.",
    },
    {
      id: "prefecture",
      label: "Prefecture",
      section: STAY,
      sample: "TOKYO",
      answer: "The prefecture of your first hotel",
      meaning: "A prefecture is like a state.",
    },
    {
      id: "stayCity",
      label: "City",
      section: STAY,
      detail: "stayCity",
      answer: "The city or ward in your hotel booking",
    },
    {
      id: "stayAddress",
      label: "Address",
      section: STAY,
      detail: "stayAddress",
      answer: "The street part of the address in your hotel booking",
      meaning: "If you stay with a friend or relative, put their address.",
    },
    {
      id: "stayName",
      label: "Hotel name, place of stay",
      section: STAY,
      detail: "stayName",
      answer: "The name of your first hotel",
      meaning: "If you stay with a friend or relative, put their name.",
    },
    {
      id: "stayPhone",
      label: "Contact phone number",
      section: STAY,
      detail: "stayPhone",
      write: "phoneJapan",
      answer: "Your hotel's phone number, digits only",
      meaning: "A phone number for the place you stay. With a friend or relative, it's theirs.",
    },
    {
      id: "feelIll",
      label: "Do you feel any abnormality in your physical condition (fever, cough)?",
      section: HEALTH,
      kind: "declaration",
      answer: "No, if you feel well",
      meaning:
        "Whether you feel ill now. If you are ill when you arrive, tell the quarantine officer.",
    },
    {
      id: "cardArriveDate",
      label: "Date of Arrival in Japan",
      section: CARD,
      kind: "skip",
      sample: "01/05/2027",
      answer: "The same landing date as higher up",
    },
    {
      id: "cardFlight",
      label: "Last flight No.",
      section: CARD,
      kind: "skip",
      sample: "MH88",
      answer: "The letters and digits of the flight that lands in Japan, like MH88",
      meaning: "If two airlines share the flight, use the number of the one that flies the plane.",
      watch: "It doesn't mean your flight home, or the first flight of a trip with a change.",
    },
    {
      id: "purpose",
      label: "Purpose of visit",
      section: CARD,
      preset: "Tourism",
      answer: "Tourism, for a holiday",
      meaning:
        "The other choices are probably Business, Visiting relatives and Other. If you choose Other, you must describe it.",
    },
    {
      id: "stayLength",
      label: "Intended length of stay in Japan",
      section: CARD,
      sample: "7 days",
      answer: "Your real number of days, 90 or less for a holiday",
      meaning: "If there are boxes for years and months, put 0 in them.",
      watch: "Don't put 90 just because it's the limit.",
    },
    {
      id: "deported",
      label:
        "Have you ever been deported from Japan, have you ever departed from Japan under a departure order, or have you ever been denied entry to Japan?",
      section: CARD,
      kind: "declaration",
      answer: "No, if this has never happened to you",
      meaning: "Whether Japan ever sent you home, ordered you to leave or refused to let you in.",
    },
    {
      id: "criminalRecord",
      label: "Have you ever been found guilty in a criminal case in Japan or in another country?",
      section: CARD,
      kind: "declaration",
      answer: "No, if this has never happened to you",
      meaning:
        "Any country counts, Malaysia too. If your answer is Yes, ask the Japanese embassy before you travel.",
    },
    {
      id: "drugsWeapons",
      label:
        "Do you presently have in your possession narcotics, marijuana, opium, stimulants, or other controlled substances, firearms, crossbow, swords, explosives or other such items?",
      section: CARD,
      kind: "declaration",
      answer: "No, if you carry none of these",
      meaning:
        "Whether you are carrying drugs or weapons. If you take strong prescription medicine, check Japan's rules for it before you travel.",
    },
    {
      id: "followLaws",
      label: "Do you intend to comply with Japanese laws and regulations?",
      section: CARD,
      when: "Expected from January 2027",
      kind: "declaration",
      answer: "Yes, if you intend to",
      meaning:
        "A new question, so you may not see it yet. The news says that No stops the online form, and an officer will ask you questions.",
      unconfirmed: true,
    },
    {
      id: "customsForFamily",
      label:
        "Will you input accompanied personal effects and unaccompanied articles for accompanying family members at the same time?",
      section: FAMILY,
      when: "Only if you added family members",
      kind: "declaration",
      answer: "Yes, if the same customs answers are true for them",
      meaning:
        "It copies your customs answers to the family members in your account. If their answers are different, choose No and fill in each person.",
      watch: "One QR code doesn't cover the family. Each person still needs their own.",
    },
    {
      id: "customsProhibited",
      label:
        "Prohibited items(s) from being brought into Japan (e.g. Narcotic drugs, Firearms, and Explosives)",
      section: CUSTOMS_1,
      kind: "declaration",
      answer: "No, if you carry none of these",
      meaning: "Whether you carry things that are banned in Japan.",
    },
    {
      id: "customsFood",
      label: "Meat products, Vegetables, Fruits, Animals, Plants and other Restricted item(s)",
      section: CUSTOMS_1,
      kind: "declaration",
      answer: "Yes, if you carry any of these. No, if you carry none",
      meaning:
        "Food, plants and animals must be checked. Meat includes sausages, jerky, bak kwa and serunding. Fresh fruit and vegetables count too.",
      watch: "Don't forget snacks with meat in them.",
      unconfirmed: true,
    },
    {
      id: "customsGold",
      label: "Gold bullion or products of gold",
      section: CUSTOMS_1,
      kind: "declaration",
      answer: "Yes, if you bring any gold bar or gold product. No, if you bring none",
      meaning:
        "Japan Customs says to declare gold whatever the amount or value, and even if it isn't new.",
      unconfirmed: true,
    },
    {
      id: "customsAllowance",
      label: "Goods (purchases, souvenirs, gifts, etc.) exceeding duty-free allowance",
      section: CUSTOMS_1,
      kind: "declaration",
      answer: "No, if you are within the limits",
      meaning:
        "The limits for each adult are 3 bottles of alcohol (about 760 ml each), 200 cigarettes, 2 ounces of perfume, and other goods worth up to 200,000 yen in total.",
      watch: "People under 20 have no allowance for alcohol or tobacco.",
      unconfirmed: true,
    },
    {
      id: "customsCommercial",
      label: "Commercial goods or samples",
      section: CUSTOMS_1,
      kind: "declaration",
      answer: "No, if you bring nothing to sell",
      meaning: "Things to sell, or samples for a business.",
    },
    {
      id: "customsForOthers",
      label: "Any items you have been requested from someone else to bring into Japan",
      section: CUSTOMS_1,
      kind: "declaration",
      answer: "No, if everything you carry is yours",
      meaning: "Answer Yes if someone gave you a package to bring.",
    },
    {
      id: "customsCash",
      label:
        "Cash, Checks (including T/C), Promissory Notes, Securities which exceed the amount of 1,000,000 yen or its equivalent, or precious metals, etc. exceeding 1kg",
      section: CUSTOMS_2,
      kind: "declaration",
      answer: "No, if you carry 1,000,000 yen or less and no more than 1 kg of precious metal",
      meaning:
        "Whether you carry a lot of money or precious metal. If your answer is Yes, you need an extra form.",
      watch: "Count all your cash together, ringgit too, not only the yen.",
    },
    {
      id: "customsSentBags",
      label:
        "Unaccompanied articles: Do you have baggage separately sent by mail, etc. including relocation moving package?",
      section: CUSTOMS_3,
      kind: "declaration",
      answer: "No, if you didn't post or ship any bags",
      meaning: "Bags or boxes that travel to Japan without you.",
      watch: "Checked-in bags on your own flight don't count.",
    },
    {
      id: "customsAmounts",
      label:
        "Alcoholic beverages (Bottle(s)), Cigarettes (Piece(s)), Heat-Not-Burn (Box(es)), Cigars (Piece(s)), Others (g), Perfume (oz)",
      section: CUSTOMS_GOODS,
      kind: "declaration",
      answer: "The amount you bring of each, or 0 if you bring none",
      meaning: "How much alcohol, tobacco and perfume you bring, with one box for each.",
    },
    {
      id: "customsGoods",
      label: "Article name, Quantity, Unit, Market value, Currency",
      section: CUSTOMS_GOODS,
      optional: true,
      kind: "declaration",
      answer: "List only goods you must declare",
      meaning:
        "Up to 8 lines for other goods. Leave out things for your own use when each kind is worth 10,000 yen or less overseas.",
    },
    {
      id: "terms",
      label: "The above entry is true and correct",
      section: SEND,
      kind: "skip",
      answer: "Check everything, tick it, then press Register",
      meaning: "After that you can open the QR code.",
    },
  ],
  unconfirmed:
    "how to fill in the two name boxes when your passport shows no surname, because we found no answer from the Japanese government. The questions come from the June 2026 manual, so the form may have changed a little. We haven't seen every choice for nationality, occupation and purpose, and found no official opening day.",
  sources: [
    {
      label: "Digital Agency: Visit Japan Web",
      url: "https://services.digital.go.jp/en/visit-japan-web/",
    },
    {
      label: "Japan Customs: online declaration",
      url: "https://www.customs.go.jp/english/passenger/declaration/declaration_app.html",
    },
    {
      label: "Japan Customs: allowances",
      url: "https://www.customs.go.jp/english/summary/passenger.htm",
    },
    {
      label: "Embassy of Japan in Malaysia: visas",
      url: "https://www.my.emb-japan.go.jp/itpr_en/visainfo_c.html",
    },
    {
      label: "Visit Japan Web manual (saved copy)",
      url: "https://web.archive.org/web/20260715123424/https://www.vjw.digital.go.jp/manual/main/visitjapanweb_manual_en.html",
    },
  ],
};
