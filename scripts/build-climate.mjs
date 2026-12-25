/**
 * Builds public/climate/<COUNTRY>.json: the official monthly averages behind "Usually" on the
 * weather card. They come from the World Weather Information Service, where national weather
 * services publish their own cities' averages through the WMO. Its terms ask that the source is
 * credited and the figures are reproduced accurately, so no figure is rounded or adjusted here; a
 * city with a missing or impossible figure is left out. Only wrong positions and heights, which
 * decide who sees a city's averages, are corrected. Taiwan, which that service leaves out, comes
 * from its own weather service's open data.
 *
 *   node scripts/build-climate.mjs <folder for the downloads>
 *
 * Run it about once a year. Downloads already in the folder are reused.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SOURCE = "https://worldweather.wmo.int/en/json";
/** Open data under Taiwan's Open Government Data License: data.gov.tw/en/datasets/9208. */
const TAIWAN = "https://cwaopendata.s3.ap-northeast-1.amazonaws.com/Climate";
const OUT = new URL("../public/climate/", import.meta.url).pathname;
const HEADERS = { "User-Agent": "travel-planner-climate-build/1.0" };
const folder = process.argv[2];
if (!folder) throw new Error("Say where to keep the downloads.");
mkdirSync(folder, { recursive: true });

/**
 * Cities the service puts in the wrong spot, some by hundreds of kilometres: Huatulco, a beach
 * town, is given the position of Oaxaca City. Positions are the town's own, from GeoNames.
 */
const POSITIONS = {
  // Central Park's own averages, placed at JFK airport: Newark was nearer to the city.
  278: ["New York City, New York", 40.779, -73.969],
  1038: ["Mahackala", 42.978, 47.5],
  1164: ["Chittagong", 22.338, 91.832],
  1274: ["Wangdi Phodrang", 27.486, 89.899],
  1284: ["Huatulco", 15.753, -96.134],
  1287: ["Leon", 21.122, -101.683],
  1340: ["Thaba-Tseka", -29.522, 28.608],
  1459: ["Shahrekord", 32.326, 50.857],
  1493: ["Lethem", 3.373, -59.8],
  1914: ["Kerry", 51.949, -10.222],
  // The rainforest station on Maui, placed in the beach town of the same name on Oahu.
  1991: ["Kailua, Hawaii", 20.891, -156.213],
  2050: ["Kano", 12, 8.517],
  2930: ["Tambacounda", 13.771, -13.667],
  3504: ["Benin", 6.338, 5.626],
};

/**
 * Heights in metres of towns whose position in the service is roughly right but falls on the
 * hill or valley beside them, which would hide the town's averages from its own visitors.
 */
const HEIGHTS = {
  5: ["Funchal", 112],
  67: ["Vanadzor", 1314],
  89: ["Pulau Pinang", 14],
  109: ["Arequipa", 2397],
  897: ["Gilgit", 1469],
  911: ["Khorog", 2083],
  1116: ["Turrialba", 674],
  1189: ["Nueva Concepcion", 339],
  1201: ["Merida", 1436],
  1275: ["Bumthang", 2587],
  1276: ["Mongar", 1800],
  1312: ["Tuggeranong", 577],
  1335: ["Mokhotlong", 2200],
  1406: ["Madha", 60],
  1579: ["Dharamsala", 1379],
  1601: ["Kohima", 1448],
  1794: ["Embu", 1329],
  1860: ["Tianshui", 1153],
  1868: ["Yushu", 3687],
  1912: ["Ullapool", 16],
  2158: ["Taunggyi", 1405],
  2955: ["Samtse", 432],
  2956: ["Thimphu", 2314],
  2957: ["Trashigang", 1184],
  2962: ["Ghorahi", 680],
  2964: ["Jumla", 2327],
  2983: ["Isoka", 1324],
  3509: ["Jomsom", 2927],
};

/**
 * Cities the service lists under the country they belong to, which people pick as a place of its
 * own. They stay in that country's file as well, for whoever picks the country.
 */
const TERRITORIES = {
  305: "GF",
  306: "GP",
  307: "MQ",
  471: "NF",
  582: "FO",
  583: "GL",
  681: "CX",
  683: "CC",
  850: "PR",
  1372: "JE",
  1373: "GG",
  1377: "BM",
  1829: "AW",
  1954: "GU",
};

/** Service names that differ from the browser's English country names. */
const COUNTRY_NAMES = {
  "Antigua and Barbuda": "AG",
  "Bolivia (Plurinational State of)": "BO",
  "Bosnia and Herzegovina": "BA",
  // Only the Cayman Islands send averages under this name.
  "British Caribbean Territories": "KY",
  "Brunei Darussalam": "BN",
  "Cabo Verde": "CV",
  Congo: "CG",
  "Cook Islands": "CK",
  "Curaçao and Sint Maarten": "CW",
  "Côte d'Ivoire": "CI",
  "Democratic Republic of the Congo": "CD",
  "Hong Kong, China": "HK",
  "Gambia (The)": "GM",
  "Iran (Islamic Republic of)": "IR",
  "Lao People's Democratic Republic": "LA",
  "Libya (State of)": "LY",
  "Macao, China": "MO",
  "Micronesia (Federated States of)": "FM",
  "Micronesia, Federated States of": "FM",
  Myanmar: "MM",
  "Republic of Korea": "KR",
  "Democratic People's Republic of Korea": "KP",
  "Republic of Moldova": "MD",
  "Russian Federation": "RU",
  "Sao Tome and Principe": "ST",
  "Syrian Arab Republic": "SY",
  "The former Yugoslav Republic of Macedonia": "MK",
  "North Macedonia": "MK",
  "Trinidad and Tobago": "TT",
  Türkiye: "TR",
  "United Kingdom of Great Britain and Northern Ireland": "GB",
  "United Republic of Tanzania": "TZ",
  "United States of America": "US",
  "Venezuela, Bolivarian Republic of": "VE",
  "Viet Nam": "VN",
  "State of Palestine": "PS",
  "Côte d’Ivoire": "CI",
  Eswatini: "SZ",
  "Czech Republic": "CZ",
  "Netherlands (Kingdom of the)": "NL",
  "Saint Lucia": "LC",
  "Saint Kitts and Nevis": "KN",
  "Saint Vincent and the Grenadines": "VC",
};

/**
 * These services sent record highs and lows, not averages (Bishkek "usually" 42°), which shows
 * as a day-to-night gap no climate has.
 */
const NOT_AVERAGES = new Set(["KG", "BJ", "CI"]);

/** Figures that belong to another place: Tiruchirapalli's show its driest months as its wettest. */
const WRONG_FIGURES = new Set(["Tiruchirapalli"]);

function countryCodes() {
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const map = new Map();
  for (let a = 65; a <= 90; a++)
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const name = names.of(code);
      // Retired codes (DD, BU, ...) answer with today's name; keep only a code that is its own.
      if (name && name !== code && new Intl.Locale("und", { region: code }).region === code)
        if (!map.has(name)) map.set(name, code);
    }
  for (const [name, code] of Object.entries(COUNTRY_NAMES)) map.set(name, code);
  return map;
}

async function text(url) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, { headers: HEADERS });
    if (response.ok) return response.text();
    if (response.status === 404) return "{}";
    if (attempt === 5) throw new Error(`${response.status} ${url.slice(0, 120)}`);
    const wait = Number(response.headers.get("retry-after")) || 5 * (attempt + 1);
    await new Promise((done) => setTimeout(done, (wait + 1) * 1000));
  }
}

/** Runs `job` over `list`, a few at a time, so the service isn't hammered. */
async function each(list, size, job) {
  const queue = [...list];
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (queue.length) await job(queue.shift());
    }),
  );
}

/** "TR" is a trace of rain: too little to measure. */
function figure(value) {
  if (value === "TR") return 0;
  if (value === null || value === undefined || value === "" || value === "NULL") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

const listText = await text(`${SOURCE}/full_city_list.txt`);
const rows = listText
  .split("\n")
  .map((line) => line.match(/"([^"]*)"/g)?.map((cell) => cell.slice(1, -1)))
  .filter((cells) => cells?.length === 3 && /^\d+$/.test(cells[2]));

await each(rows, 5, async ([, , id]) => {
  const file = join(folder, `${id}.json`);
  if (!existsSync(file)) writeFileSync(file, await text(`${SOURCE}/${id}_en.json`));
});

const codes = countryCodes();
const unknown = new Set();
const dropped = [];
const byCountry = new Map();
for (const [country, listed, id] of rows) {
  const city = JSON.parse(readFileSync(join(folder, `${id}.json`), "utf8")).city;
  const climate = city?.climate;
  const months = climate?.climateMonth;
  if (!Array.isArray(months) || months.length !== 12) continue;
  const code = codes.get(country) ?? codes.get(country.replace(/^France - /, ""));
  if (!code) {
    unknown.add(country);
    continue;
  }
  if (NOT_AVERAGES.has(code) || WRONG_FIGURES.has(listed)) continue;
  const column = (key) => months.map((m) => figure(m[key]));
  const high = column("maxTemp");
  const low = column("minTemp");
  const rain = column("rainfall");
  const days = column("raindays");
  const lat = figure(city.cityLatitude);
  const lng = figure(city.cityLongitude);
  const why =
    [...high, ...low, ...rain].includes(null) || lat === null || lng === null || (!lat && !lng)
      ? "missing figures"
      : high.some((h, i) => h <= low[i])
        ? "high below low"
        : Math.max(...high) > 50 || Math.min(...low) < -60
          ? "impossible temperature"
          : climate.rainunit && climate.rainunit !== "mm"
            ? "rain not in mm"
            : Math.min(...rain) < 0
              ? "negative rain"
              : null;
  if (why) {
    dropped.push(`${listed}, ${country}: ${why}`);
    continue;
  }
  // Centimetres sent as millimetres: a wet tropical town with a millimetre per rainy day.
  const total = (list) => list.reduce((sum, value) => sum + (value ?? 0), 0);
  const perWetDay = total(rain) / Math.max(1, total(days));
  if (Math.abs(lat) < 30 && total(days) > 60 && perWetDay < 3) {
    dropped.push(`${listed}, ${country}: rain in the wrong unit`);
    continue;
  }
  // Rain days are optional: an impossible count is dropped, the rest of the city stays.
  const length = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  // Fifteen days of rain that bring a few millimetres between them are days with a report, not
  // days with rain. In the tropics only: a northern winter's drizzle really is that light.
  const goodDays =
    (Math.abs(lat) >= 30 || days.every((d, i) => d < 15 || rain[i] / d >= 1.5)) &&
    days.every((d, i) => d !== null && d >= 0 && d <= length[i]) &&
    total(days) > 0 &&
    perWetDay < 60;
  const entry = {
    id: Number(id),
    name: city.cityName,
    lat,
    lng,
    elevation: null,
    years: climate.datab && climate.datae ? `${climate.datab}-${climate.datae}` : null,
    high,
    low,
    rain,
    rainDays: goodDays ? days : null,
  };
  const service = { name: city.member.orgName };
  const file = byCountry.get(code) ?? { service, cities: [] };
  file.cities.push(entry);
  byCountry.set(code, file);
}

const all = [...byCountry.values()].flatMap((f) => f.cities);
const byId = new Map(all.map((c) => [String(c.id), c]));
/** The city a correction is for, unless the service has since given its number to another. */
const corrected = (id, name) => {
  const city = byId.get(id);
  if (city?.name === name) return city;
  console.log(`Correction for ${name} (${id}) no longer fits: it's ${city?.name ?? "gone"} now`);
  return null;
};
for (const [id, [name, lat, lng]] of Object.entries(POSITIONS)) {
  const city = corrected(id, name);
  if (city) Object.assign(city, { lat, lng });
}

// Heights, so a hill town never borrows the averages of the plain below it. They are kept by
// position, so a corrected position gets its own height.
const spotOf = (c) => `${c.id}@${c.lat},${c.lng}`;
const heights = join(folder, "elevations.json");
const known = existsSync(heights) ? JSON.parse(readFileSync(heights, "utf8")) : {};
const missing = all.filter((c) => known[spotOf(c)] === undefined);
for (let i = 0; i < missing.length; i += 100) {
  const part = missing.slice(i, i + 100);
  const query = `latitude=${part.map((c) => c.lat)}&longitude=${part.map((c) => c.lng)}`;
  const { elevation } = JSON.parse(await text(`https://api.open-meteo.com/v1/elevation?${query}`));
  part.forEach((c, j) => (known[spotOf(c)] = Math.round(elevation[j])));
  writeFileSync(heights, JSON.stringify(known));
}
for (const c of all) c.elevation = known[spotOf(c)];
for (const [id, [name, metres]] of Object.entries(HEIGHTS)) {
  const city = corrected(id, name);
  if (city) city.elevation = metres;
}

for (const [code, file] of [...byCountry])
  for (const city of file.cities) {
    const territory = TERRITORIES[city.id];
    if (!territory || territory === code) continue;
    const own = byCountry.get(territory) ?? { service: file.service, cities: [] };
    own.cities.push(city);
    byCountry.set(territory, own);
  }

// Taiwan isn't in the WMO's service; its own weather service publishes the same kind of averages.
if (byCountry.has("TW")) console.log("TW is in the WMO's service now: its own file can go");
else {
  const file = async (name) => {
    const path = join(folder, `${name}.json`);
    if (!existsSync(path)) writeFileSync(path, await text(`${TAIWAN}/${name}.json`));
    return JSON.parse(readFileSync(path, "utf8")).cwaopendata.resources.resource.data;
  };
  const places = new Map(
    (await file("C-B0074-001")).stationsStatus.station.map((p) => [p.StationID, p]),
  );
  const cities = (await file("C-B0027-001")).surfaceObs.location.map(
    ({ station, stationObsStatistics: { AirTemperature: air, Precipitation: rain } }) => {
      const place = places.get(station.StationID);
      const column = (data, key) => {
        const list = data.monthly.map((m) => figure(m[key]));
        if (list.length !== 12 || list.includes(null))
          throw new Error(`${station.StationID} ${key}`);
        return list;
      };
      return {
        url: "https://data.gov.tw/en/datasets/9208",
        name: station.StationNameEN.toLowerCase().replace(/(^| )[a-z]/g, (c) => c.toUpperCase()),
        lat: Number(place.StationLatitude),
        lng: Number(place.StationLongitude),
        elevation: Math.round(Number(place.StationAltitude)),
        years: `${air.StationStartYear}-${air.StationEndYear}`,
        high: column(air, "Maximum"),
        low: column(air, "Minimum"),
        rain: column(rain, "Accumulation"),
        rainDays: column(rain, "GE01Days"),
      };
    },
  );
  const service = {
    name: "Central Weather Administration, Taiwan",
    // Using it depends on showing this.
    licence: { name: "Open Government Data License", url: "https://data.gov.tw/license" },
  };
  byCountry.set("TW", { service, cities });
}

mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(OUT)) if (/^[A-Z]{2}\.json$/.test(old)) rmSync(join(OUT, old));
for (const [code, file] of byCountry)
  writeFileSync(join(OUT, `${code}.json`), JSON.stringify(file));

const total = [...byCountry.values()].reduce((sum, f) => sum + f.cities.length, 0);
console.log(`${total} cities in ${byCountry.size} countries`);
console.log(`Left out: ${dropped.length}`, dropped.slice(0, 20));
if (unknown.size) console.log("No country code for:", [...unknown]);
