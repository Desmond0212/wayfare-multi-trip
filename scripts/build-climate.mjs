/**
 * Builds public/climate/<COUNTRY>.json: the official monthly averages behind "Usually" on the
 * weather card. They come from the World Weather Information Service, where national weather
 * services publish their own cities' averages through the WMO. Its terms ask that the source is
 * credited and the figures are reproduced accurately, so nothing is rounded or adjusted here; a
 * city with a missing or impossible figure is left out. climate-extra.json adds places the WMO's
 * service doesn't have, typed in from the official table each one links to.
 *
 *   node scripts/build-climate.mjs <folder for the downloads>
 *
 * Run it about once a year. Downloads already in the folder are reused.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SOURCE = "https://worldweather.wmo.int/en/json";
const OUT = new URL("../public/climate/", import.meta.url).pathname;
const HEADERS = { "User-Agent": "travel-planner-climate-build/1.0" };
const folder = process.argv[2];
if (!folder) throw new Error("Say where to keep the downloads.");
mkdirSync(folder, { recursive: true });

/** Service names that differ from the browser's English country names. */
const COUNTRY_NAMES = {
  "Antigua and Barbuda": "AG",
  "Bolivia (Plurinational State of)": "BO",
  "Bosnia and Herzegovina": "BA",
  "British Caribbean Territories": null,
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
  const goodDays =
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

// Heights, so a hill town never borrows the averages of the plain below it.
const all = [...byCountry.values()].flatMap((f) => f.cities);
const heights = join(folder, "elevations.json");
const known = existsSync(heights) ? JSON.parse(readFileSync(heights, "utf8")) : {};
const missing = all.filter((c) => known[c.id] === undefined);
for (let i = 0; i < missing.length; i += 100) {
  const part = missing.slice(i, i + 100);
  const query = `latitude=${part.map((c) => c.lat)}&longitude=${part.map((c) => c.lng)}`;
  const { elevation } = JSON.parse(await text(`https://api.open-meteo.com/v1/elevation?${query}`));
  part.forEach((c, j) => (known[c.id] = Math.round(elevation[j])));
  writeFileSync(heights, JSON.stringify(known));
}
for (const c of all) c.elevation = known[c.id];

const extra = JSON.parse(readFileSync(new URL("./climate-extra.json", import.meta.url), "utf8"));
for (const [code, file] of Object.entries(extra))
  if (byCountry.has(code)) console.log(`${code} is in the WMO's service now: drop it from extras`);
  else byCountry.set(code, file);

mkdirSync(OUT, { recursive: true });
for (const old of readdirSync(OUT)) if (/^[A-Z]{2}\.json$/.test(old)) rmSync(join(OUT, old));
for (const [code, file] of byCountry)
  writeFileSync(join(OUT, `${code}.json`), JSON.stringify(file));

const total = [...byCountry.values()].reduce((sum, f) => sum + f.cities.length, 0);
console.log(`${total} cities in ${byCountry.size} countries`);
console.log(`Left out: ${dropped.length}`, dropped.slice(0, 20));
if (unknown.size) console.log("No country code for:", [...unknown]);
