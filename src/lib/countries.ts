/**
 * Countries: every ISO 3166-1 code for the picker (names come from the browser's own
 * Intl data), plus travel essentials for the countries in ESSENTIALS.
 *
 * Essentials follow the app's data rule: a country without an entry shows no essentials
 * rather than a guess. Sources: plug types and voltage from the IEC "World Plugs" list
 * (https://www.iec.ch/world-plugs); emergency numbers from each country's official listing as
 * collected in "List of emergency telephone numbers" (Wikipedia). Compiled December 2026;
 * the app tells travellers to double-check before they go.
 */

export const ESSENTIALS_CHECKED = "2026-12";
export const ESSENTIALS_SOURCES = [
  { label: "IEC World Plugs", url: "https://www.iec.ch/world-plugs" },
  {
    label: "List of emergency telephone numbers",
    url: "https://en.wikipedia.org/wiki/List_of_emergency_telephone_numbers",
  },
];

export interface CountryEssentials {
  currency: string;
  plugs: string[];
  voltage: string;
  emergency: { label: string; number: string }[];
  drivesOn: "left" | "right";
  /** IANA time zone used for "time difference". */
  timeZone: string;
  /** The country spans several time zones; the difference shown is for `timeZone`'s city. */
  multipleTimeZones?: boolean;
  callingCode: string;
}

const e = (label: string, number: string) => ({ label, number });

export const ESSENTIALS: Record<string, CountryEssentials> = {
  JP: {
    currency: "JPY",
    plugs: ["A", "B"],
    voltage: "100 V",
    emergency: [e("Police", "110"), e("Ambulance & fire", "119")],
    drivesOn: "left",
    timeZone: "Asia/Tokyo",
    callingCode: "+81",
  },
  KR: {
    currency: "KRW",
    plugs: ["C", "F"],
    voltage: "220 V",
    emergency: [e("Police", "112"), e("Ambulance & fire", "119")],
    drivesOn: "right",
    timeZone: "Asia/Seoul",
    callingCode: "+82",
  },
  CN: {
    currency: "CNY",
    plugs: ["A", "C", "I"],
    voltage: "220 V",
    emergency: [e("Police", "110"), e("Ambulance", "120"), e("Fire", "119")],
    drivesOn: "right",
    timeZone: "Asia/Shanghai",
    callingCode: "+86",
  },
  HK: {
    currency: "HKD",
    plugs: ["G"],
    voltage: "220 V",
    emergency: [e("Police, ambulance & fire", "999")],
    drivesOn: "left",
    timeZone: "Asia/Hong_Kong",
    callingCode: "+852",
  },
  TW: {
    currency: "TWD",
    plugs: ["A", "B"],
    voltage: "110 V",
    emergency: [e("Police", "110"), e("Ambulance & fire", "119")],
    drivesOn: "right",
    timeZone: "Asia/Taipei",
    callingCode: "+886",
  },
  TH: {
    currency: "THB",
    plugs: ["A", "B", "C", "O"],
    voltage: "230 V",
    emergency: [
      e("Police", "191"),
      e("Ambulance", "1669"),
      e("Fire", "199"),
      e("Tourist police", "1155"),
    ],
    drivesOn: "left",
    timeZone: "Asia/Bangkok",
    callingCode: "+66",
  },
  VN: {
    currency: "VND",
    plugs: ["A", "C", "D"],
    voltage: "220 V",
    emergency: [e("Police", "113"), e("Fire", "114"), e("Ambulance", "115")],
    drivesOn: "right",
    timeZone: "Asia/Ho_Chi_Minh",
    callingCode: "+84",
  },
  MY: {
    currency: "MYR",
    plugs: ["G"],
    voltage: "240 V",
    emergency: [e("Police, ambulance & fire", "999")],
    drivesOn: "left",
    timeZone: "Asia/Kuala_Lumpur",
    callingCode: "+60",
  },
  SG: {
    currency: "SGD",
    plugs: ["G"],
    voltage: "230 V",
    emergency: [e("Police", "999"), e("Ambulance & fire", "995")],
    drivesOn: "left",
    timeZone: "Asia/Singapore",
    callingCode: "+65",
  },
  ID: {
    currency: "IDR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [
      e("All emergencies", "112"),
      e("Police", "110"),
      e("Ambulance", "118"),
      e("Fire", "113"),
    ],
    drivesOn: "left",
    timeZone: "Asia/Jakarta",
    multipleTimeZones: true,
    callingCode: "+62",
  },
  PH: {
    currency: "PHP",
    plugs: ["A", "B", "C"],
    voltage: "220 V",
    emergency: [e("All emergencies", "911")],
    drivesOn: "right",
    timeZone: "Asia/Manila",
    callingCode: "+63",
  },
  KH: {
    currency: "KHR",
    plugs: ["A", "C", "G"],
    voltage: "230 V",
    emergency: [e("Police", "117"), e("Fire", "118"), e("Ambulance", "119")],
    drivesOn: "right",
    timeZone: "Asia/Phnom_Penh",
    callingCode: "+855",
  },
  IN: {
    currency: "INR",
    plugs: ["C", "D", "M"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "left",
    timeZone: "Asia/Kolkata",
    callingCode: "+91",
  },
  NP: {
    currency: "NPR",
    plugs: ["C", "D", "M"],
    voltage: "230 V",
    emergency: [e("Police", "100"), e("Fire", "101"), e("Ambulance", "102")],
    drivesOn: "left",
    timeZone: "Asia/Kathmandu",
    callingCode: "+977",
  },
  LK: {
    currency: "LKR",
    plugs: ["D", "G"],
    voltage: "230 V",
    emergency: [e("Police", "119"), e("Fire", "110"), e("Ambulance", "1990")],
    drivesOn: "left",
    timeZone: "Asia/Colombo",
    callingCode: "+94",
  },
  AE: {
    currency: "AED",
    plugs: ["C", "D", "G"],
    voltage: "230 V",
    emergency: [e("Police", "999"), e("Ambulance", "998"), e("Fire", "997")],
    drivesOn: "right",
    timeZone: "Asia/Dubai",
    callingCode: "+971",
  },
  QA: {
    currency: "QAR",
    plugs: ["D", "G"],
    voltage: "240 V",
    emergency: [e("Police, ambulance & fire", "999")],
    drivesOn: "right",
    timeZone: "Asia/Qatar",
    callingCode: "+974",
  },
  TR: {
    currency: "TRY",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Istanbul",
    callingCode: "+90",
  },
  GB: {
    currency: "GBP",
    plugs: ["G"],
    voltage: "230 V",
    emergency: [e("All emergencies", "999 or 112")],
    drivesOn: "left",
    timeZone: "Europe/London",
    callingCode: "+44",
  },
  IE: {
    currency: "EUR",
    plugs: ["G"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112 or 999")],
    drivesOn: "left",
    timeZone: "Europe/Dublin",
    callingCode: "+353",
  },
  FR: {
    currency: "EUR",
    plugs: ["C", "E"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Paris",
    callingCode: "+33",
  },
  DE: {
    currency: "EUR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("Ambulance & fire", "112"), e("Police", "110")],
    drivesOn: "right",
    timeZone: "Europe/Berlin",
    callingCode: "+49",
  },
  IT: {
    currency: "EUR",
    plugs: ["C", "F", "L"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Rome",
    callingCode: "+39",
  },
  ES: {
    currency: "EUR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Madrid",
    callingCode: "+34",
  },
  PT: {
    currency: "EUR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Lisbon",
    callingCode: "+351",
  },
  NL: {
    currency: "EUR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Amsterdam",
    callingCode: "+31",
  },
  BE: {
    currency: "EUR",
    plugs: ["C", "E"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Brussels",
    callingCode: "+32",
  },
  CH: {
    currency: "CHF",
    plugs: ["C", "J"],
    voltage: "230 V",
    emergency: [
      e("All emergencies", "112"),
      e("Police", "117"),
      e("Ambulance", "144"),
      e("Fire", "118"),
    ],
    drivesOn: "right",
    timeZone: "Europe/Zurich",
    callingCode: "+41",
  },
  AT: {
    currency: "EUR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Vienna",
    callingCode: "+43",
  },
  CZ: {
    currency: "CZK",
    plugs: ["C", "E"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Prague",
    callingCode: "+420",
  },
  PL: {
    currency: "PLN",
    plugs: ["C", "E"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Warsaw",
    callingCode: "+48",
  },
  HU: {
    currency: "HUF",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Budapest",
    callingCode: "+36",
  },
  HR: {
    currency: "EUR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Zagreb",
    callingCode: "+385",
  },
  GR: {
    currency: "EUR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Athens",
    callingCode: "+30",
  },
  DK: {
    currency: "DKK",
    plugs: ["C", "E", "F", "K"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Copenhagen",
    callingCode: "+45",
  },
  SE: {
    currency: "SEK",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Stockholm",
    callingCode: "+46",
  },
  NO: {
    currency: "NOK",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("Police", "112"), e("Ambulance", "113"), e("Fire", "110")],
    drivesOn: "right",
    timeZone: "Europe/Oslo",
    callingCode: "+47",
  },
  FI: {
    currency: "EUR",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Europe/Helsinki",
    callingCode: "+358",
  },
  IS: {
    currency: "ISK",
    plugs: ["C", "F"],
    voltage: "230 V",
    emergency: [e("All emergencies", "112")],
    drivesOn: "right",
    timeZone: "Atlantic/Reykjavik",
    callingCode: "+354",
  },
  US: {
    currency: "USD",
    plugs: ["A", "B"],
    voltage: "120 V",
    emergency: [e("All emergencies", "911")],
    drivesOn: "right",
    timeZone: "America/New_York",
    multipleTimeZones: true,
    callingCode: "+1",
  },
  CA: {
    currency: "CAD",
    plugs: ["A", "B"],
    voltage: "120 V",
    emergency: [e("All emergencies", "911")],
    drivesOn: "right",
    timeZone: "America/Toronto",
    multipleTimeZones: true,
    callingCode: "+1",
  },
  MX: {
    currency: "MXN",
    plugs: ["A", "B"],
    voltage: "127 V",
    emergency: [e("All emergencies", "911")],
    drivesOn: "right",
    timeZone: "America/Mexico_City",
    multipleTimeZones: true,
    callingCode: "+52",
  },
  BR: {
    currency: "BRL",
    plugs: ["C", "N"],
    voltage: "127 V or 220 V (varies by city)",
    emergency: [e("Police", "190"), e("Ambulance", "192"), e("Fire", "193")],
    drivesOn: "right",
    timeZone: "America/Sao_Paulo",
    multipleTimeZones: true,
    callingCode: "+55",
  },
  AU: {
    currency: "AUD",
    plugs: ["I"],
    voltage: "230 V",
    emergency: [e("All emergencies", "000"), e("From a mobile, also", "112")],
    drivesOn: "left",
    timeZone: "Australia/Sydney",
    multipleTimeZones: true,
    callingCode: "+61",
  },
  NZ: {
    currency: "NZD",
    plugs: ["I"],
    voltage: "230 V",
    emergency: [e("All emergencies", "111")],
    drivesOn: "left",
    timeZone: "Pacific/Auckland",
    callingCode: "+64",
  },
  EG: {
    currency: "EGP",
    plugs: ["C", "F"],
    voltage: "220 V",
    emergency: [e("Police", "122"), e("Ambulance", "123"), e("Fire", "180")],
    drivesOn: "right",
    timeZone: "Africa/Cairo",
    callingCode: "+20",
  },
  MA: {
    currency: "MAD",
    plugs: ["C", "E"],
    voltage: "220 V",
    emergency: [e("Police", "19"), e("Ambulance & fire", "15")],
    drivesOn: "right",
    timeZone: "Africa/Casablanca",
    callingCode: "+212",
  },
  ZA: {
    currency: "ZAR",
    plugs: ["C", "D", "M", "N"],
    voltage: "230 V",
    emergency: [e("Police", "10111"), e("Ambulance", "10177"), e("From a mobile", "112")],
    drivesOn: "left",
    timeZone: "Africa/Johannesburg",
    callingCode: "+27",
  },
};

/** Every ISO 3166-1 alpha-2 code with a country (names come from Intl). */
const CODES =
  "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(
    " ",
  );

let displayNames: Intl.DisplayNames | null = null;

export function countryName(code: string): string {
  try {
    displayNames ??= new Intl.DisplayNames(["en"], { type: "region" });
    return displayNames.of(code) ?? code;
  } catch {
    return code;
  }
}

export function flagEmoji(countryCode: string): string {
  if (!/^[A-Za-z]{2}$/.test(countryCode)) return "";
  return String.fromCodePoint(
    ...[...countryCode.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65),
  );
}

export interface CountryOption {
  code: string;
  name: string;
  flag: string;
}

let allCountries: CountryOption[] | null = null;

export function allCountryOptions(): CountryOption[] {
  allCountries ??= CODES.map((code) => ({
    code,
    name: countryName(code),
    flag: flagEmoji(code),
  })).sort((a, b) => a.name.localeCompare(b.name));
  return allCountries;
}

/** Popular picks for the new-trip screen. */
export const POPULAR_COUNTRIES = [
  "JP",
  "KR",
  "TH",
  "TW",
  "VN",
  "SG",
  "ID",
  "FR",
  "IT",
  "GB",
  "US",
  "AU",
];

export function searchCountries(query: string): CountryOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return allCountryOptions()
    .filter((c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q)
    .sort(
      (a, b) =>
        Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)),
    )
    .slice(0, 12);
}

export function essentialsFor(code: string): CountryEssentials | null {
  return ESSENTIALS[code] ?? null;
}

/** Currency codes for pickers: everything the browser knows, common ones first. */
export function currencyOptions(): string[] {
  const common = [
    "USD",
    "EUR",
    "GBP",
    "JPY",
    "MYR",
    "SGD",
    "AUD",
    "CNY",
    "HKD",
    "KRW",
    "THB",
    "TWD",
    "VND",
    "IDR",
    "INR",
    "CAD",
    "NZD",
    "PHP",
    "CHF",
  ];
  let all: string[] = [];
  try {
    all =
      (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.(
        "currency",
      ) ?? [];
  } catch {
    all = [];
  }
  return [...new Set([...common, ...all])];
}

export function currencyName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * Hours between two time zones right now, e.g. +1 or -7.5. Null when either zone is unknown
 * to the browser.
 */
export function hoursBetween(fromZone: string, toZone: string, at = new Date()): number | null {
  const offset = (zone: string) => {
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        timeZoneName: "longOffset",
      }).formatToParts(at);
      const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "";
      const match = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
      if (!match) return name === "GMT" ? 0 : null;
      const sign = match[1] === "-" ? -1 : 1;
      return sign * (Number(match[2]) + Number(match[3]) / 60);
    } catch {
      return null;
    }
  };
  const from = offset(fromZone);
  const to = offset(toZone);
  return from === null || to === null ? null : to - from;
}

/**
 * The money used in a country on this trip: the one chosen for the trip, else the country's
 * own (when Wayfare knows it), else null.
 */
export function tripCurrencyFor(
  currencies: Record<string, string> | undefined,
  countryCode: string,
): string | null {
  return currencies?.[countryCode] ?? essentialsFor(countryCode)?.currency ?? null;
}
