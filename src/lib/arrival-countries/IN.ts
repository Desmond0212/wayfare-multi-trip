import type { ArrivalForm } from "@/lib/arrival-forms";

const QUICK = "Quick fill from existing data";
const PERSONAL = "Personal details";
const ARRIVAL = "Arrival details";
const ADDRESS = "Address details";
const CONTACT = "Contact details";
const MEMBERS = "Add member";
const SEND = "Submit";
const HEALTH = "Air Suvidha 2.0 (separate health form)";

export const IN: ArrivalForm = {
  countryCode: "IN",
  need: "required",
  name: "e-Arrival Card (plus the Air Suvidha 2.0 health form)",
  url: "https://indianvisaonline.gov.in/earrival/",
  app: {
    name: "Indian Visa Su-Swagatam (App Store)",
    url: "https://apps.apple.com/my/app/indian-visa-su-swagatam/id1573902563",
  },
  summary:
    "After the visa, India asks for two more things: this e-Arrival Card and the Air Suvidha health form. The card is not a visa.",
  window: "Within 72 hours before you arrive",
  opensDaysBefore: 3,
  fee: "Free, and so is the health form.",
  youGet: "A PDF with an Application Id. Show it at the airport in India.",
  entry:
    "You need a visa. With the 1-year or 5-year e-Tourist visa you can stay up to 180 days in a calendar year.",
  tips: [
    "Do the health form at airsuvidha.civilaviation.gov.in in the last 24 hours before you arrive, and before you board. Official pages say 24 or 72 hours, and this fits both.",
    "Download the finished health form. Show it at the health desk or the immigration counter.",
    "We found no way to change the card after you send it. If something is wrong, send a new one.",
    "If you lose the PDF, download it again with the Application Id, or with your passport number and nationality.",
  ],
  dateFormat: "DD/MM/YYYY",
  sampleStay: {
    arriveDate: "2027-05-01",
    leaveDate: "2027-05-07",
    stayAddress: "EXAMPLE HOTEL, 12 CONNAUGHT PLACE, NEW DELHI",
    stayCity: "DELHI",
  },
  fields: [
    {
      id: "quickFill",
      label: "Passport Number / Nationality/Region / Captcha",
      section: QUICK,
      optional: true,
      kind: "skip",
      answer: "Skip this the first time you use the form",
      meaning: "A shortcut that loads your details from an earlier form.",
    },
    {
      id: "fullName",
      label: "Full Name (as in passport)",
      section: PERSONAL,
      detail: "fullName",
      answer: "Your whole name, as printed in the passport",
      meaning:
        "Include BIN or BINTI. A Chinese name stays in the passport's order. Add A/L or A/P only if it is printed in the passport.",
      watch: "Copy the passport, not the MyKad, if the two are different.",
    },
    {
      id: "nationality",
      label: "Nationality/Region",
      section: PERSONAL,
      detail: "nationality",
      preset: "MY",
      answer: "MALAYSIA",
      meaning: "The country of your passport.",
    },
    {
      id: "passportNumber",
      label: "Passport Number",
      section: PERSONAL,
      detail: "passportNumber",
      answer: "The number on the photo page, without spaces",
      watch: "Use the same passport as for your Indian visa.",
    },
    {
      id: "purpose",
      label: "Purpose",
      section: PERSONAL,
      preset: "TOURIST",
      options: [
        "TOURIST",
        "BUSINESS",
        "MEDICAL",
        "AYUSH",
        "CONFERENCE",
        "RESEARCH",
        "STUDY",
        "EMPLOYMENT",
        "OFFICIAL/DIPLOMATIC",
        "OTHER",
      ],
      answer: "TOURIST, for a holiday on an e-Tourist visa",
      watch: "It must match your visa.",
    },
    {
      id: "arriveDate",
      label: "Date of Arrival(DD/MM/YYYY)",
      section: ARRIVAL,
      detail: "arriveDate",
      answer: "The day you land in India",
      watch: "An overnight flight lands the day after it leaves Malaysia.",
    },
    {
      id: "recentCountries",
      label: "Countries Visited in Last 6 Days",
      section: ARRIVAL,
      perPerson: true,
      unconfirmed: true,
      sample: "MALAYSIA",
      answer: "MALAYSIA, and any other country you were in",
      meaning:
        "Every country you were in during the 6 days before you arrive. The form doesn't say if your home country or a change of planes counts, so listing them is the careful answer.",
      watch: "Don't leave it empty. The form asks for a country or a tick for no country.",
    },
    {
      id: "stayAddress",
      label: "Address in India",
      section: ADDRESS,
      detail: "stayAddress",
      answer: "The name and address of your first hotel or host",
    },
    {
      id: "state",
      label: "State",
      section: ADDRESS,
      detail: "stayCity",
      answer: "The Indian state or territory of that address",
      meaning: "Pick it from the list, for example DELHI, GOA or KERALA.",
    },
    {
      id: "district",
      label: "District",
      section: ADDRESS,
      answer: "The district of that address",
      meaning:
        "The list appears after you choose the state. Ask the hotel or your host if you aren't sure.",
    },
    {
      id: "email",
      label: "Email ID",
      section: CONTACT,
      detail: "email",
      answer: "An email you can open while travelling",
    },
    {
      id: "phone",
      label: "Contact Number",
      section: CONTACT,
      detail: "phone",
      write: "phone",
      answer: "Code +60, then your number without the first 0",
      watch: "Check the country code. Don't leave the Indian code +91 there.",
    },
    {
      id: "emergencyPhone",
      label: "Emergency Contact Number",
      section: CONTACT,
      perPerson: true,
      write: "phone",
      sample: "Country code 60, then 198765432",
      answer: "A family member who isn't travelling with you: code +60, no first 0",
      meaning: "Someone to call if there is a problem.",
      watch: "It has no star, but the form still asks for it.",
    },
    {
      id: "addMember",
      label: "Add Member (Full Name, Passport Number, Nationality/Region)",
      section: MEMBERS,
      optional: true,
      kind: "skip",
      answer: "Use it for family on the same trip",
      meaning:
        "For people with the same arrival, address and contact details. You can add up to five. Copy each person's name from their passport.",
    },
    {
      id: "terms",
      label:
        'Captcha and declaration "I declare that the information provided above is true and accurate"',
      section: SEND,
      kind: "skip",
      answer: "Check everything, tick it, type the code and submit",
      meaning: "Save the PDF you get.",
    },
    {
      id: "healthPerson",
      label: "Name, gender, age, nationality and passport number",
      section: HEALTH,
      kind: "skip",
      unconfirmed: true,
      sample: "NUR AISYAH BINTI AHMAD, FEMALE, 33, MALAYSIA, A12345678",
      answer: "The same details as on the card, copied from your passport",
      meaning: "Your whole name goes in one box.",
      watch: "The name box is said to refuse the slash in A/L and A/P.",
    },
    {
      id: "ebolaCountries",
      label: "Ebola-affected countries visited in last 21 days",
      section: HEALTH,
      kind: "declaration",
      unconfirmed: true,
      answer: "No, if you were in none of them",
      meaning:
        "Whether you were in a country on the form's Ebola list. Other guides name DR Congo, Uganda, South Sudan and Kenya. More health questions are said to appear only if you name one.",
      watch: "It asks only about the countries on its list, not every country you visited.",
    },
    {
      id: "healthTrip",
      label: "Flight and address details",
      section: HEALTH,
      kind: "skip",
      unconfirmed: true,
      answer: "Copy them from your e-ticket and hotel booking",
      meaning:
        "The country you board in, the departure date, any change of planes, the airline and flight number, when you arrive in India time, onward travel and your address in India. The seat number is said to be optional.",
      watch: "Give the first airport in India where you land.",
    },
    {
      id: "healthContact",
      label: "Email and mobile number (OTP)",
      section: HEALTH,
      kind: "skip",
      unconfirmed: true,
      answer: "An email you can open straight away, and your mobile number",
      meaning: "A one-time code checks your contact details.",
      watch: "For a +60 number the code is said to come by email only, so don't wait for an SMS.",
    },
  ],
  unconfirmed:
    "the exact Air Suvidha questions. Its site blocked our check, so ours come from other guides. We also don't know if Air Suvidha or the free visa continues in 2027.",
  sources: [
    { label: "India's e-Arrival Card", url: "https://indianvisaonline.gov.in/earrival/" },
    { label: "India's Bureau of Immigration", url: "https://boi.mha.gov.in/boi/" },
    { label: "India's e-visa site", url: "https://indianvisaonline.gov.in/evisa/tvoa.html" },
    {
      label: "India's e-visa fees (PDF)",
      url: "https://indianvisaonline.gov.in/evisa/images/Etourist_fee_final.pdf",
    },
    {
      label: "Embassy of India, Manila (how long it takes)",
      url: "https://eoimanila.gov.in/electronic-visa-e-visa",
    },
    {
      label: "Embassy of India, Budapest (how long it takes)",
      url: "https://www.eoibudapest.gov.in/page/e-visa/",
    },
    {
      label: "High Commission of India, Kuala Lumpur (free e-Tourist visa)",
      url: "https://www.hcikl.gov.in/home/Visa-Consular/VISA-Information-Visa-Services/Gratis-e-Tourist-visa--30day-",
    },
    {
      label: "Embassy of India, Brasilia (Air Suvidha)",
      url: "https://eoibrasilia.gov.in/pdf/Press%20Release%20Page%20_%20Air%20Suvidha%202.0%20portal.pdf",
    },
    {
      label: "UK travel advice",
      url: "https://www.gov.uk/foreign-travel-advice/india/entry-requirements",
    },
  ],
};
