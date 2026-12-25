/**
 * Seasons as each country's own weather service gives them, read from the linked pages in
 * December 2026. Dates are long-term averages: a real season can start a week or two either side.
 * Where a page says "mid-May" the 16th is used, "late" the 21st and "early" the 10th.
 *
 * Country not here? `seasons.ts` uses the calendar seasons outside the tropics and the place's
 * own monthly rain inside them. Leave a country out rather than guess its dates;
 * `season-data.test.ts` checks every zone against the official monthly rain of the cities in it.
 */
import type { Season, Source, StormZone, Zone } from "@/lib/seasons";

export const SEASONS_CHECKED = "December 2026";

const season = (kind: Season["kind"], from: string, name: string, note?: string): Season => ({
  kind,
  name,
  from,
  ...(note && { note }),
});

const jma = (page: string) => ({
  name: "Japan Meteorological Agency",
  url: `https://www.data.jma.go.jp/cpd/baiu/kako_baiu${page}.html`,
});
/** Japan's early-summer rains, with each region's own average dates (1991-2020). */
const tsuyu = (
  page: string,
  area: string,
  from: string,
  to: string,
  near: [number, number][],
): Zone => ({
  country: "JP",
  area,
  near,
  seasons: "four",
  rains: [
    {
      name: "Rainy season (tsuyu)",
      from,
      to,
      note: "Grey, humid weeks with rain on many days.",
    },
  ],
  source: jma(page),
});

const KMA = {
  name: "Korea Meteorological Administration",
  url: "https://data.kma.go.kr/climate/rainySeason/selectRainySeasonList.do",
};
const jangma = (area: string, from: string, to: string, near: [number, number][]): Zone => ({
  country: "KR",
  area,
  near,
  seasons: "four",
  rains: [
    {
      name: "Rainy season (jangma)",
      from,
      to,
      note: "Rain comes in heavy bursts, and downpours are common into August too.",
    },
  ],
  source: KMA,
});

const IMHEN = {
  name: "Viet Nam Institute of Meteorology, Hydrology and Climate Change",
  url: "https://imh.ac.vn/files/doc/2020/KB%20BDKH%202912.pdf",
};
const TMD = {
  name: "Thai Meteorological Department",
  url: "https://tmd.go.th/info/%E0%B8%A4%E0%B8%94%E0%B8%81%E0%B8%B2%E0%B8%A5%E0%B8%82%E0%B8%AD%E0%B8%87%E0%B8%9B%E0%B8%A3%E0%B8%B0%E0%B9%80%E0%B8%97%E0%B8%A8%E0%B9%84%E0%B8%97%E0%B8%A2",
};
const METMALAYSIA = {
  name: "MetMalaysia",
  url: "https://www.met.gov.my/en/pendidikan/iklim-malaysia/",
};
const PAGASA = {
  name: "PAGASA",
  url: "https://www.pagasa.dost.gov.ph/information/climate-philippines",
};
const PAGASA_MAP = {
  name: "PAGASA climate map",
  url: "https://pubfiles.pagasa.dost.gov.ph/pagasaweb/files/climate/climate-final-3.jpg",
  size: "image, 27 MB",
};
const BMKG = {
  name: "BMKG",
  url: "https://content.bmkg.go.id/wp-content/uploads/Buku-PMK26.pdf",
  size: "PDF, 153 MB",
};
const CHINA_WEATHER = {
  name: "China Weather (CMA)",
  url: "https://news.weather.com.cn/2026/07/4720881.shtml",
};
const CMA_MEIYU_2023 = {
  name: "China Meteorological Administration",
  url: "https://www.cma.gov.cn/wmhd/2011wzbft/2011wftzb/202307/t20230712_5643212.html",
};
const meiyu = (
  area: string,
  from: string,
  to: string,
  source: Source,
  near: [number, number][],
): Zone => ({
  country: "CN",
  area,
  near,
  seasons: "four",
  rains: [{ name: "Plum rains (meiyu)", from, to, note: "Long, humid spells of rain." }],
  source,
});
const BOM = {
  name: "Bureau of Meteorology",
  url: "https://www.bom.gov.au/news-and-media/solstices-equinoxes-and-the-seasons",
};
const IMD = {
  name: "India Meteorological Department",
  url: "https://www.imdpune.gov.in/Reports/glossary.pdf",
};
const IMD_DATES = {
  name: "India Meteorological Department",
  url: "https://www.pib.gov.in/PressReleasePage.aspx?PRID=1614696&reg=48&lang=2",
};
/** India's four seasons, with the monsoon's own dates where a city has them. */
const india = (
  area: string,
  source: Source,
  arrives: string,
  leaves: string,
  where: Pick<Zone, "near" | "within"> = {},
): Zone => ({
  country: "IN",
  area,
  ...where,
  seasons: [
    season("cool", "01-01", "Winter"),
    season(
      "hot",
      "03-01",
      "Hot season",
      "Very hot on the plains, with dust or thunderstorms. Hill towns stay much cooler.",
    ),
    season("rainy", arrives, "Monsoon", "Heavy rain can flood roads and delay trains and flights."),
    season("dry", leaves, "After the monsoon"),
  ],
  source,
});
const LANKA = {
  name: "Department of Meteorology, Sri Lanka",
  url: "https://web.archive.org/web/20230105201556id_/http://www.meteo.gov.lk/index.php?option=com_content&view=article&id=94&Itemid=310&lang=en",
};
const KENYA = {
  name: "Kenya Meteorological Department",
  url: "https://meteo.go.ke/documents/67/State_of_the_Climate_Kenya_2022.pdf",
  size: "PDF, 18 MB",
};
const SAWS = {
  name: "South African Weather Service",
  url: "https://web.archive.org/web/20220802211214id_/https://www.weathersa.co.za/home/climateques",
};
const PACIFIC = {
  name: "Climate Change in the Pacific 2022",
  url: "https://www.pacificmet.net/sites/default/files/inline-files/documents/Climate_Change_in_the_Pacific_Regional_Report_2022-compressed.pdf",
};

const pacificWet = (
  country: string,
  area: string,
  source: Source = PACIFIC,
  wet = "11-01",
  dry = "05-01",
): Zone => ({
  country,
  area,
  seasons: [season("rainy", wet, "Wet season"), season("dry", dry, "Dry season")],
  source,
});

const HAWAII: [number, number][] = [
  [21.31, -157.86],
  [20.8, -156.33],
  [19.64, -155.99],
  [22.08, -159.32],
];

export const ZONES: Zone[] = [
  // Japan
  tsuyu("01", "Okinawa", "05-10", "06-21", [
    [26.21, 127.68],
    [24.34, 124.16],
    [24.81, 125.28],
  ]),
  tsuyu("02", "Amami", "05-12", "06-29", [[28.38, 129.49]]),
  tsuyu("03", "southern Kyushu", "05-30", "07-15", [
    [31.6, 130.56],
    [31.91, 131.42],
    [30.38, 130.66],
  ]),
  tsuyu("04", "northern Kyushu", "06-04", "07-19", [
    [33.59, 130.4],
    [33.25, 130.3],
    [32.75, 129.88],
    [32.8, 130.71],
    [33.24, 131.61],
    [34.19, 131.47],
  ]),
  tsuyu("05", "Shikoku", "06-05", "07-17", [
    [34.34, 134.04],
    [33.84, 132.77],
    [34.07, 134.55],
    [33.56, 133.53],
  ]),
  tsuyu("06", "Hiroshima and the Chugoku region", "06-06", "07-19", [
    [34.39, 132.46],
    [34.66, 133.93],
    [35.5, 134.24],
    [35.47, 133.05],
  ]),
  tsuyu("07", "Osaka, Kyoto and the Kinki region", "06-06", "07-19", [
    [34.69, 135.5],
    [35.01, 135.77],
    [34.69, 135.18],
    [34.69, 135.8],
    [35.0, 135.87],
    [34.23, 135.17],
  ]),
  tsuyu("08", "Nagoya and the Tokai region", "06-06", "07-19", [
    [35.18, 136.91],
    [34.98, 138.38],
    [35.42, 136.76],
    [36.14, 137.25],
    [34.73, 136.51],
  ]),
  tsuyu("09", "Tokyo and the Kanto-Koshin region", "06-07", "07-19", [
    [35.68, 139.76],
    [35.44, 139.64],
    [35.61, 140.12],
    [35.86, 139.65],
    [36.37, 140.47],
    [36.57, 139.88],
    [36.75, 139.6],
    [36.39, 139.06],
    [35.66, 138.57],
    [35.5, 138.77],
    [35.23, 139.11],
    [36.65, 138.18],
    [36.24, 137.97],
  ]),
  tsuyu("10", "Kanazawa and the Hokuriku region", "06-11", "07-23", [
    [36.56, 136.66],
    [36.7, 137.21],
    [36.06, 136.22],
    [37.92, 139.04],
  ]),
  tsuyu("11", "Sendai and southern Tohoku", "06-12", "07-24", [
    [38.27, 140.87],
    [38.24, 140.36],
    [37.75, 140.47],
    [37.49, 139.93],
  ]),
  tsuyu("12", "northern Tohoku", "06-15", "07-28", [
    [40.82, 140.74],
    [39.72, 140.1],
    [39.7, 141.15],
  ]),
  {
    country: "JP",
    area: "Hokkaido, which has no rainy season",
    near: [
      [43.06, 141.35],
      [41.77, 140.73],
      [43.77, 142.36],
      [42.92, 143.2],
      [42.98, 144.38],
      [44.02, 144.27],
    ],
    seasons: "four",
    source: {
      name: "Japan Meteorological Agency",
      url: "https://www.jma.go.jp/jma/kishou/know/faq/faq33.html",
    },
  },

  // South Korea
  jangma("Jeju", "06-19", "07-20", [
    [33.5, 126.53],
    [33.25, 126.56],
  ]),
  jangma("southern Korea", "06-23", "07-24", [
    [35.18, 129.08],
    [35.87, 128.6],
    [35.54, 129.31],
    [35.84, 129.21],
    [35.82, 127.15],
    [35.16, 126.85],
    [34.76, 127.66],
    [36.57, 128.73],
  ]),
  jangma("Seoul and central Korea", "06-25", "07-26", [
    [37.57, 126.98],
    [37.46, 126.71],
    [37.88, 127.73],
    [37.75, 128.9],
    [38.21, 128.59],
    [36.35, 127.38],
    [36.64, 127.49],
  ]),

  // Taiwan, Hong Kong, Macao, China
  {
    country: "TW",
    area: "Taiwan",
    seasons: "four",
    rains: [
      {
        name: "Plum rains (meiyu)",
        from: "05-01",
        to: "06-30",
        peak: "mid-May to mid-June",
      },
      {
        name: "Summer rains",
        from: "07-01",
        to: "09-30",
        note: "Mostly from typhoons and afternoon storms, and heaviest in the south.",
      },
    ],
    source: {
      name: "Central Weather Administration",
      url: "https://www.cwa.gov.tw/Data/service/hottopic/14277057430.pdf",
    },
  },
  {
    // The months the north-east monsoon prevails, when this coast has clearly more rainy days than
    // the rest of Taiwan: question 18, cwa.gov.tw/V8/C/K/Encyclopedia/climate/climate2-11.txt.
    // The plum rains are the whole island's, above.
    country: "TW",
    area: "Keelung, Jiufen and Yilan",
    near: [
      [25.13, 121.74],
      [25.11, 121.84],
      [25.22, 121.64],
      [25.02, 121.94],
      [24.86, 121.82],
      [24.76, 121.76],
      [24.68, 121.77],
      [24.6, 121.86],
      [24.46, 121.8],
    ],
    // Taipei begins 16 km away.
    within: 14,
    seasons: "four",
    rains: [
      {
        name: "North-east monsoon rains",
        from: "09-01",
        to: "02-28",
        note: "Rain on more than half the days, clearly more often than in Taipei.",
      },
      {
        name: "Plum rains (meiyu)",
        from: "05-01",
        to: "06-30",
        peak: "mid-May to mid-June",
      },
    ],
    source: {
      name: "Central Weather Administration",
      url: "https://www.cwa.gov.tw/V8/C/K/Encyclopedia/climate/climate2_list.html",
    },
  },
  {
    // The peak months: hko.gov.hk/en/cis/climahk.htm
    country: "HK",
    area: "Hong Kong",
    seasons: "four",
    rains: [
      {
        name: "Rainy season",
        from: "04-01",
        to: "09-30",
        peak: "May to September",
        note: "Heavy rainstorms can flood streets for a few hours.",
      },
    ],
    source: {
      name: "Hong Kong Observatory",
      url: "https://www.hko.gov.hk/en/wservice/warning/rainstor.htm",
    },
  },
  {
    country: "MO",
    area: "Macao",
    seasons: "four",
    rains: [{ name: "Rainy months", from: "04-01", to: "09-30", peak: "June" }],
    source: {
      name: "Macao Meteorological and Geophysical Bureau",
      url: "https://www.dsmg.gov.mo/en/30-year-statistics",
    },
  },
  {
    // The second season: cma.gov.cn/2011xwzx/2011xqxxw/2011xqxyw/202204/t20220408_4743726.html
    country: "CN",
    area: "southern China",
    near: [
      [23.13, 113.26],
      [22.54, 114.06],
      [25.27, 110.29],
      [22.82, 108.32],
      [24.48, 118.09],
      [26.07, 119.3],
      [21.48, 109.12],
    ],
    seasons: "four",
    rains: [
      { name: "First rainy season", from: "04-09", to: "07-04", peak: "mid-May" },
      {
        name: "Second rainy season",
        from: "07-05",
        to: "09-30",
        note: "Mostly from typhoons and summer storms.",
      },
    ],
    source: {
      name: "China Meteorological Administration",
      url: "https://www.cma.gov.cn/2011xzt/20160518/202603/t20260330_7696005.html",
    },
  },
  // Tropical, and wet for longer than the rest of the south.
  {
    country: "CN",
    area: "Hainan",
    near: [
      [18.25, 109.51],
      [20.04, 110.2],
      [19.25, 110.47],
    ],
    seasons: "rain",
  },
  meiyu("Shanghai", "06-19", "07-10", CMA_MEIYU_2023, [[31.23, 121.47]]),
  meiyu("Hangzhou and Zhejiang", "06-08", "07-08", CMA_MEIYU_2023, [
    [30.27, 120.16],
    [29.87, 121.54],
    [30.0, 120.58],
    [28.0, 120.7],
    [29.08, 119.65],
  ]),
  meiyu(
    "Nanjing, Suzhou and Jiangsu",
    "06-19",
    "07-13",
    {
      name: "China Meteorological Administration",
      url: "https://www.cma.gov.cn/2011xwzx/2011xgzdt/202406/t20240619_6359970.html",
    },
    [
      [32.06, 118.8],
      [31.3, 120.58],
      [31.49, 120.31],
      [32.39, 119.41],
    ],
  ),
  meiyu(
    "Wuhan",
    "06-15",
    "07-11",
    {
      name: "Wuhan city government",
      url: "https://www.wuhan.gov.cn/hdjl/rdhy/202406/t20240618_2417748.shtml",
    },
    [[30.59, 114.31]],
  ),
  meiyu("Huangshan, Nanchang and Changsha", "06-09", "07-10", CHINA_WEATHER, [
    [30.13, 118.17],
    [28.68, 115.86],
    [28.23, 112.94],
  ]),
  meiyu("Yichang and the middle Yangtze", "06-14", "07-16", CHINA_WEATHER, [[30.69, 111.29]]),
  meiyu("Hefei and the area north of the Yangtze", "06-23", "07-14", CHINA_WEATHER, [
    [31.82, 117.23],
  ]),
  {
    // The start is on the linked page; the usual end, 14 October, follows from the 2024 review
    // (news.weather.com.cn/2024/12/3987797.shtml: "20 October, 6 days late").
    country: "CN",
    area: "southwest China",
    near: [
      [25.04, 102.72],
      [25.6, 100.27],
      [26.87, 100.23],
      [27.83, 99.7],
      [22.01, 100.8],
    ],
    seasons: "four",
    rains: [{ name: "Rainy season", from: "05-26", to: "10-14" }],
    source: {
      name: "China Meteorological Administration",
      url: "https://www.cma.gov.cn/2011xwzx/2011xqxxw/2011xqxyw/202406/t20240612_6343215.html",
    },
  },
  {
    country: "CN",
    area: "Beijing and northern China",
    near: [
      [39.9, 116.4],
      [39.13, 117.2],
      [38.04, 114.51],
      [37.87, 112.55],
      [40.08, 113.3],
    ],
    seasons: "four",
    rains: [
      {
        name: "Rainy season",
        from: "07-18",
        to: "08-17",
        note: "Most of the year's rain comes in summer, often as sudden downpours.",
      },
    ],
    source: {
      name: "China Meteorological Administration",
      url: "https://www.cma.gov.cn/2011xzt/20160518/202409/t20240912_6576169.html",
    },
  },
  {
    // The page gives 2023's dates and how far off the usual ones they were.
    country: "CN",
    area: "northeast China",
    near: [
      [45.8, 126.53],
      [43.82, 125.32],
      [41.8, 123.43],
      [38.91, 121.6],
    ],
    seasons: "four",
    rains: [{ name: "Rainy season", from: "06-13", to: "08-31" }],
    source: {
      name: "China Meteorological Administration",
      url: "https://www.cma.gov.cn/2011xwzx/2011xqxxw/2011xqxyw/202310/t20231023_5841233.html",
    },
  },
  {
    // No rainy season with dates that fit: western China's named autumn rains bring less than
    // its summers do, so its own wettest months say more.
    country: "CN",
    area: "China",
    near: [
      [34.34, 108.94],
      [36.07, 120.38],
      [36.65, 117.12],
      [43.82, 87.62],
      [36.06, 103.83],
      [40.84, 111.75],
      [34.75, 113.63],
      [30.57, 104.07],
      [33.26, 103.92],
      [29.56, 106.55],
      [26.65, 106.63],
      [29.12, 110.48],
      [29.65, 91.14],
      [40.14, 94.66],
    ],
    seasons: "four",
    source: {
      name: "China Meteorological Administration",
      url: "https://www.cma.gov.cn/kppd/kppdsytj/201606/t20160613_313864.html",
    },
  },

  // Vietnam
  {
    country: "VN",
    area: "Hanoi and the Red River Delta",
    near: [
      [21.03, 105.85],
      [20.86, 106.68],
      [20.95, 107.07],
      [20.25, 105.97],
      [20.66, 105.08],
    ],
    seasons: [
      season("rainy", "05-01", "Rainy season", "Hot, with heavy showers. August is often wettest."),
      season(
        "dry",
        "11-01",
        "Dry season",
        "Cooler than the south, and often grey with drizzle until March.",
      ),
    ],
    source: IMHEN,
  },
  {
    country: "VN",
    area: "Vietnam's northwest mountains",
    near: [
      [21.39, 103.02],
      [21.33, 103.91],
      [22.39, 103.46],
    ],
    seasons: [season("rainy", "04-01", "Rainy season"), season("dry", "10-01", "Dry season")],
    source: IMHEN,
  },
  {
    country: "VN",
    area: "Vietnam's northeast mountains",
    near: [
      [22.82, 104.98],
      [22.34, 103.84],
      [22.67, 106.26],
      [21.85, 106.76],
    ],
    seasons: [season("rainy", "04-01", "Rainy season"), season("dry", "11-01", "Dry season")],
    source: IMHEN,
  },
  {
    country: "VN",
    area: "Hue and Vietnam's north-central coast",
    near: [
      [16.46, 107.59],
      [17.47, 106.6],
      [18.67, 105.69],
    ],
    seasons: [
      season(
        "rainy",
        "08-01",
        "Rainy season",
        "Later than in Hanoi. October is usually the wettest month, and floods can happen.",
      ),
      season("dry", "01-01", "Dry season"),
    ],
    source: IMHEN,
  },
  {
    // The start is on the linked page; the ministry's climate report (IMHEN above) counts the
    // season to December.
    country: "VN",
    area: "Da Nang, Nha Trang and the south-central coast",
    near: [
      [16.05, 108.2],
      [15.88, 108.33],
      [15.12, 108.8],
      [13.78, 109.22],
      [13.09, 109.3],
      [12.24, 109.19],
      [11.57, 108.99],
    ],
    seasons: [
      season(
        "rainy",
        "09-01",
        "Rainy season",
        "Heaviest in October around Da Nang and November around Nha Trang, when floods can happen.",
      ),
      season("dry", "01-01", "Dry season"),
    ],
    source: {
      name: "Viet Nam National Centre for Hydro-Meteorological Forecasting",
      url: "https://kttv.gov.vn/upload/khihau/2026/6/15/dbqg_khhm_20260615_1500-1.pdf",
    },
  },
  {
    country: "VN",
    area: "Da Lat and the Central Highlands",
    near: [
      [11.94, 108.44],
      [12.67, 108.04],
      [13.98, 108.0],
      [14.35, 108.0],
    ],
    seasons: [season("rainy", "05-01", "Rainy season"), season("dry", "11-01", "Dry season")],
    source: IMHEN,
  },
  {
    country: "VN",
    area: "Ho Chi Minh City and the south",
    near: [
      [10.78, 106.7],
      [10.03, 105.79],
      [10.35, 107.08],
      [10.22, 103.96],
      [9.18, 105.15],
      [8.69, 106.61],
      [10.93, 108.1],
    ],
    seasons: [
      season("rainy", "05-01", "Rainy season", "Mostly short, heavy downpours."),
      season("dry", "11-01", "Dry season", "Rain often carries on into November."),
    ],
    source: IMHEN,
  },

  // Thailand
  {
    country: "TH",
    area: "Bangkok, Chiang Mai and most of Thailand",
    near: [
      [13.76, 100.5],
      [18.79, 98.98],
      [19.91, 99.84],
      [19.36, 98.44],
      [16.43, 102.83],
      [15.23, 104.86],
      [14.35, 100.57],
      [14.02, 99.53],
      [12.92, 100.88],
      [12.24, 102.51],
      [12.57, 99.96],
    ],
    seasons: [
      season("rainy", "05-16", "Rainy season"),
      season("cool", "10-16", "Cool season", "Much less rain, and the most comfortable months."),
      season("hot", "02-16", "Hot season", "The hottest months, with a few sudden storms."),
    ],
    source: TMD,
  },
  {
    country: "TH",
    area: "Phuket, Krabi and the Andaman coast",
    near: [
      [7.88, 98.39],
      [8.09, 98.91],
      [8.64, 98.25],
      [9.96, 98.63],
      [7.56, 99.61],
      [6.62, 100.07],
      [6.49, 99.3],
    ],
    seasons: [
      season("rainy", "05-16", "Rainy season", "Seas are often rough, and some boats stop."),
      season("cool", "10-16", "Cool season", "Showers can last into November, then it's drier."),
      season("hot", "02-16", "Hot season"),
    ],
    source: TMD,
  },
  {
    country: "TH",
    area: "Koh Samui and the southern Gulf coast",
    near: [
      [9.51, 100.01],
      [9.73, 100.03],
      [10.1, 99.84],
      [9.14, 99.33],
      [10.49, 99.18],
      [8.43, 99.96],
      [7.19, 100.6],
      [6.43, 101.82],
    ],
    seasons: [
      season(
        "rainy",
        "05-16",
        "Rainy season",
        "Lasts until December here. May to September usually brings moderate rain; October to December are by far the wettest months.",
      ),
      season("cool", "01-01", "Cool season"),
      season("hot", "02-16", "Hot season"),
    ],
    source: TMD,
  },

  // Mainland South-East Asia
  {
    country: "KH",
    area: "Cambodia",
    seasons: [
      season("rainy", "05-01", "Rainy season", "September is usually wettest."),
      season("dry", "11-01", "Dry season", "Coolest in December and January, hottest in April."),
    ],
    source: {
      name: "Cambodia Ministry of Water Resources and Meteorology",
      url: "https://www.jma.go.jp/jma/en/Activities/RIC_Workshop_2013/documents/pre/02.%20presentation%20(Cambodia).pdf",
    },
  },
  {
    country: "LA",
    area: "Laos",
    seasons: [
      season("rainy", "05-16", "Rainy season"),
      season("dry", "10-16", "Dry season", "Coolest in December and January, hottest in April."),
    ],
    source: {
      name: "Lao Department of Meteorology and Hydrology",
      url: "https://www.jma.go.jp/jma/jma-eng/satellite/ra2wigosproject/documents/joint_meeting_program_presentation/CountryReport/Laos.pdf",
    },
  },
  {
    country: "MM",
    area: "Myanmar",
    seasons: [
      season("rainy", "05-01", "Rainy season"),
      season("cool", "11-01", "Cool, dry season"),
      season("hot", "03-01", "Hot, dry season"),
    ],
    source: {
      name: "Myanmar Department of Meteorology and Hydrology",
      url: "https://www.jma.go.jp/jma/jma-eng/satellite/ra2wigosproject/documents/joint_meeting_program_presentation/CountryReport/Myanmar.pdf",
    },
  },

  // Malaysia, Singapore, Brunei. Malaysia's other coasts follow their own monthly rain, which
  // differs from town to town more than the national summary does.
  {
    // The monsoon's own months (November to March): met.gov.my/en/pendidikan/fenomena-cuaca/
    country: "MY",
    area: "the east coast of Peninsular Malaysia",
    within: 90,
    near: [
      [5.33, 103.14],
      [6.13, 102.24],
      [3.81, 103.33],
      [2.79, 104.17],
      [5.91, 102.74],
      [2.43, 103.84],
      [4.77, 103.42],
    ],
    seasons: [
      season(
        "rainy",
        "11-01",
        "Wettest months",
        "The northeast monsoon brings heavy rain. Check that your island resort and boat are running.",
      ),
      season(
        "drier",
        "02-01",
        "Less rainy months",
        "The northeast monsoon itself lasts until March.",
      ),
      season("between", "10-01", "Between monsoons", "Storms build up again."),
    ],
    source: METMALAYSIA,
  },
  {
    country: "SG",
    area: "Singapore",
    seasons: [
      season(
        "rainy",
        "12-01",
        "Northeast monsoon, wet phase",
        "Spells of rain that can last a day or two.",
      ),
      season("drier", "01-16", "Northeast monsoon, dry phase", "Windier, with less rain."),
      season("between", "03-16", "Between monsoons", "Hot afternoons, often with thunderstorms."),
      season(
        "drier",
        "06-01",
        "Southwest monsoon",
        "Short showers, and sometimes gusty early storms.",
      ),
      season("between", "10-01", "Between monsoons", "Wetter, with thunderstorms most afternoons."),
    ],
    source: {
      name: "Meteorological Service Singapore",
      url: "https://www.weather.gov.sg/climate-climate-of-singapore/",
    },
  },
  {
    country: "BN",
    area: "Brunei",
    seasons: [
      season("rainy", "10-21", "Wettest months", "December is usually the peak."),
      season("drier", "01-21", "Driest months"),
      season(
        "between",
        "04-01",
        "Showery months",
        "Warm, with a smaller rainy peak from May to July.",
      ),
    ],
    source: {
      name: "Brunei Darussalam Meteorological Department",
      url: "http://web.archive.org/web/20260103070114/https://www.met.gov.bn/SitePages/climate.aspx",
    },
  },

  // Indonesia: only the areas whose dates were read. Elsewhere its monthly rain decides.
  {
    country: "ID",
    area: "south Bali",
    within: 30,
    near: [
      [-8.65, 115.22],
      [-8.72, 115.17],
      [-8.69, 115.26],
      [-8.83, 115.09],
    ],
    seasons: [season("rainy", "11-01", "Rainy season"), season("dry", "04-11", "Dry season")],
    source: BMKG,
  },
  {
    country: "ID",
    area: "central Bali",
    within: 12,
    near: [[-8.51, 115.26]],
    seasons: [season("rainy", "10-01", "Rainy season"), season("dry", "04-21", "Dry season")],
    source: BMKG,
  },
  {
    country: "ID",
    area: "central Jakarta",
    within: 15,
    near: [[-6.2, 106.83]],
    seasons: [
      season("rainy", "11-11", "Rainy season", "Heavy rain can flood roads."),
      season("dry", "05-11", "Dry season"),
    ],
    source: BMKG,
  },

  // Philippines
  {
    country: "PH",
    area: "Manila and the western Philippines",
    near: [
      [14.6, 120.98],
      [16.41, 120.6],
      [17.57, 120.39],
      [18.2, 120.59],
      [14.83, 120.28],
      [13.76, 121.06],
      [12.0, 120.2],
      [11.18, 119.39],
      [10.72, 122.56],
      [15.49, 120.97],
      [14.17, 121.24],
    ],
    seasons: [
      season("rainy", "06-01", "Rainy season", "July to September are usually the wettest."),
      season("cool", "12-01", "Cool, dry season"),
      season("hot", "03-01", "Hot, dry season"),
    ],
    source: PAGASA,
  },
  {
    country: "PH",
    area: "the Pacific side of the Philippines",
    near: [
      [9.85, 126.05],
      [9.78, 125.49],
      [13.58, 124.23],
      [12.97, 124.0],
      [11.61, 125.43],
      [14.11, 122.96],
      [15.76, 121.56],
      [14.75, 121.65],
    ],
    seasons: [
      season(
        "rainy",
        "11-01",
        "Wettest months",
        "Heavy rain often starts in October around Bicol, and lasts into March around Surigao and Siargao.",
      ),
      season("drier", "03-01", "Less rainy months", "There's no real dry season on this side."),
    ],
    source: {
      name: "PAGASA",
      url: "https://www.pagasa.dost.gov.ph/information/climate-change-in-the-philippines",
    },
  },
  {
    country: "PH",
    area: "the central Philippines",
    near: [
      [10.32, 123.89],
      [9.94, 123.4],
      [9.31, 123.31],
      [10.68, 122.95],
      [11.97, 121.92],
      [9.74, 118.74],
      [17.61, 121.73],
      [12.37, 123.62],
    ],
    seasons: [
      season("rainy", "06-01", "Rainy season"),
      season("cool", "12-01", "Cool season", "Drier, though showers still happen."),
      season("hot", "03-01", "Hot season"),
    ],
    source: PAGASA,
  },
  {
    country: "PH",
    area: "Bohol, Leyte and Mindanao",
    near: [
      [9.65, 123.86],
      [11.24, 125.0],
      [7.07, 125.61],
      [8.48, 124.65],
      [6.12, 125.17],
    ],
    seasons: [season("always-wet", "01-01", "Rain all year", "There's no dry season here.")],
    source: PAGASA_MAP,
  },
  {
    country: "TL",
    area: "Timor-Leste",
    seasons: [season("rainy", "12-01", "Wet season"), season("dry", "05-01", "Dry season")],
    source: {
      name: "Timor-Leste National Directorate of Meteorology and Geophysics",
      url: "https://www.jma.go.jp/jma/jma-eng/satellite/ra2wigosproject/documents/joint_meeting_program_presentation/CountryReport/Timor-Leste.pdf",
    },
  },

  // South Asia
  india("India", IMD, "06-01", "10-01"),
  india("Mumbai", IMD_DATES, "06-11", "10-08", { near: [[19.08, 72.88]], within: 60 }),
  india("Delhi", IMD_DATES, "06-27", "09-25", { near: [[28.61, 77.21]], within: 60 }),
  india("Kolkata", IMD_DATES, "06-11", "10-12", { near: [[22.57, 88.36]], within: 60 }),
  {
    country: "IN",
    area: "Kerala",
    within: 90,
    near: [
      [8.52, 76.94],
      [9.93, 76.27],
      [10.09, 77.06],
      [11.25, 75.78],
      // Ooty and Coonoor: in Tamil Nadu, but on the rainy side of the mountains.
      [11.41, 76.7],
    ],
    seasons: [
      season("cool", "01-01", "Winter", "Warm and mostly dry."),
      season("hot", "03-01", "Hot season"),
      season("rainy", "06-01", "Monsoon", "It reaches India here first, usually on 1 June."),
      season("between", "10-01", "After the monsoon", "October and November are still wet here."),
    ],
    source: IMD_DATES,
  },
  {
    country: "IN",
    area: "Tamil Nadu",
    within: 90,
    near: [
      [13.08, 80.27],
      [11.94, 79.81],
      [10.79, 78.7],
      [10.77, 79.84],
      [9.93, 78.12],
      [9.29, 79.31],
      [11.02, 76.96],
      [8.08, 77.55],
      [10.24, 77.49],
    ],
    seasons: [
      season("cool", "01-01", "Winter", "Mostly dry and pleasant."),
      season("hot", "03-01", "Hot season"),
      season(
        "drier",
        "06-01",
        "Southwest monsoon",
        "Only some showers here: the main rain comes later.",
      ),
      season(
        "rainy",
        "10-01",
        "Northeast monsoon",
        "The main rains, usually from about 20 October on the coast.",
      ),
    ],
    source: {
      name: "India Meteorological Department, Chennai",
      url: "https://web.archive.org/web/20261029042320id_/https://mausam.imd.gov.in/chennai/mcdata/ne_monsoon_2024.pdf",
    },
  },
  {
    // The monsoon hardly reaches here, so India's national seasons don't fit.
    country: "IN",
    area: "Kashmir and Ladakh",
    near: [
      [34.08, 74.8],
      [34.15, 77.58],
      [34.56, 76.13],
    ],
    within: 130,
    seasons: "four",
  },
  {
    country: "LK",
    area: "Colombo, Galle and the hill country",
    near: [
      [6.93, 79.86],
      [6.05, 80.22],
      [5.95, 80.55],
      [7.29, 80.63],
      [6.95, 80.79],
      [7.21, 79.84],
    ],
    seasons: [
      season("between", "03-01", "Between monsoons", "Warm, with afternoon thunderstorms."),
      season(
        "rainy",
        "05-01",
        "Southwest monsoon",
        "Rain falls mainly on this side of the island.",
      ),
      season(
        "rainy",
        "10-01",
        "Between monsoons",
        "Often the wettest weeks, with a risk of floods.",
      ),
      season("drier", "12-01", "Northeast monsoon", "The drier time on this side of the island."),
    ],
    source: LANKA,
  },
  {
    country: "LK",
    area: "the north, east and southeast of Sri Lanka",
    near: [
      [6.87, 81.05],
      [6.28, 81.29],
      [6.12, 81.12],
      [9.66, 80.01],
      [8.58, 81.23],
      [7.72, 81.7],
      [6.84, 81.83],
      [8.31, 80.4],
      [7.96, 80.76],
      [8.98, 79.9],
    ],
    seasons: [
      season("between", "03-01", "Between monsoons", "Warm, with some thunderstorms."),
      season("dry", "05-01", "Southwest monsoon", "The dry time on this side of the island."),
      season("rainy", "10-01", "Rainy season", "Stormy at first, then the northeast monsoon."),
    ],
    source: LANKA,
  },
  {
    country: "NP",
    area: "Nepal",
    seasons: [
      season(
        "rainy",
        "06-13",
        "Monsoon",
        "Landslides can close mountain roads, and clouds hide the peaks.",
      ),
      season("autumn", "10-03", "After the monsoon"),
      season("winter", "12-01", "Winter"),
      season("spring", "03-01", "Before the monsoon"),
    ],
    source: {
      name: "Department of Hydrology and Meteorology, Nepal",
      url: "https://dhm.gov.np/uploads/dhm/climateService/1777966598_255c8bb3c67df349af0e.pdf",
    },
  },
  {
    // The northern mountains and Balochistan get most of their rain in winter instead.
    country: "PK",
    area: "Punjab and Sindh",
    near: [
      [31.55, 74.34],
      [33.68, 73.05],
      [31.42, 73.08],
      [30.16, 71.52],
      [29.4, 71.68],
      [27.7, 68.86],
      [25.4, 68.36],
      [24.86, 67.01],
    ],
    within: 120,
    seasons: "four",
    rains: [
      { name: "Monsoon", from: "07-01", to: "09-30", note: "Heavy rain can flood city streets." },
    ],
    source: {
      name: "Pakistan Meteorological Department",
      url: "https://web.archive.org/web/20260115115905id_/https://cdpc.pmd.gov.pk/Monsoon_2023_update/Pakistan_Monsoon_2023_Rainfall_Update.htm",
    },
  },
  {
    country: "MV",
    area: "the Maldives",
    seasons: [
      season("rainy", "05-16", "Wet season", "The southwest monsoon: rain, wind and rougher seas."),
      season("between", "12-01", "Changing monsoons"),
      season("dry", "01-01", "Dry season", "The northeast monsoon, with the most sunshine."),
      season("between", "04-01", "Changing monsoons"),
    ],
    source: {
      name: "Maldives Meteorological Service",
      url: "https://web.archive.org/web/20240129122334id_/https://www.meteorology.gov.mv/climate",
    },
  },
  {
    country: "BD",
    area: "Bangladesh",
    seasons: [
      season("cool", "12-01", "Winter", "Dry, with foggy mornings."),
      season("hot", "03-01", "Hot season", "Severe thunderstorms (nor'westers) are common."),
      season("rainy", "06-01", "Monsoon", "Floods are common."),
      season("dry", "10-01", "After the monsoon"),
    ],
    source: {
      name: "Climate of Bangladesh (MET Norway)",
      url: "https://www.met.no/publikasjoner/met-report/met-report-2016/_/attachment/download/b50e3f06-4485-4f34-b642-0a1e86f12c7d:a483b63367b0f087f3bd9410e135a5e0837d1927/MET-report-08-2016.pdf",
    },
  },

  // The Gulf
  {
    country: "AE",
    area: "the United Arab Emirates",
    seasons: [
      season("winter", "12-01", "Winter", "Mild and mostly sunny, with a little rain."),
      season("spring", "04-01", "Warming up", "Changeable, with a storm now and then."),
      season("summer", "06-01", "Summer", "Extreme heat and humidity: plan indoor middays."),
      season("autumn", "10-01", "Cooling down", "Foggy mornings are common."),
    ],
    source: {
      name: "UAE Ministry of Climate Change and Environment",
      url: "https://www.moccae.gov.ae/assets/download/55c81500/4th%20UAE%20National%20Communication%20Report.pdf.aspx?view=true",
    },
  },
  {
    country: "SA",
    area: "Saudi Arabia",
    seasons: "four",
    source: {
      name: "National Center for Meteorology, Saudi Arabia",
      url: "https://www.ncm.gov.sa/en/climate/climate-of-kingdom",
    },
  },

  {
    // Only the coast below the Dhofar mountains; the desert behind them stays dry and hot. The late
    // start (15 July in 2025) and August are from the Civil Aviation Authority's 2025 climate report.
    country: "OM",
    area: "Salalah and the Dhofar coast",
    near: [
      [17.02, 54.09],
      [16.99, 54.69],
      [16.88, 53.77],
    ],
    within: 40,
    seasons: [
      season(
        "rainy",
        "06-21",
        "Khareef (monsoon)",
        "Drizzle and fog rather than heavy rain, cooler than the rest of Oman, with a rough sea. It can start weeks late, and is usually at its height in August.",
      ),
      season("dry", "09-22", "Dry season"),
    ],
    source: {
      name: "Oman News Agency",
      url: "https://omannews.gov.om/topics/en/128/show/117492",
    },
  },

  // Africa and the Indian Ocean
  {
    country: "KE",
    area: "Nairobi and most of Kenya",
    near: [
      [-1.29, 36.82],
      [-1.5, 35.15],
      [-1.09, 35.87],
      [-2.65, 37.25],
      [-3.4, 38.56],
      [-0.42, 36.95],
      [0.57, 37.53],
      // Naivasha: nearer to Nakuru, but as dry in July as Nairobi.
      [-0.72, 36.43],
    ],
    seasons: [
      season("rainy", "03-01", "Long rains", "April is usually the wettest month."),
      season("drier", "06-01", "Between the rains"),
      season("rainy", "10-01", "Short rains"),
      season("drier", "01-01", "Between the rains"),
    ],
    source: KENYA,
  },
  {
    country: "KE",
    area: "western Kenya",
    // Not the northern desert.
    within: 120,
    near: [
      [-0.09, 34.77],
      [0.28, 34.75],
      [0.52, 35.27],
      [1.02, 35.0],
      [-0.37, 35.29],
      [-0.68, 34.77],
      [-0.3, 36.08],
    ],
    seasons: [
      season("rainy", "03-01", "Long rains", "April is usually the wettest month."),
      season(
        "rainy",
        "06-01",
        "June to August rains",
        "Unlike much of Kenya, it stays rainy here.",
      ),
      season("drier", "09-01", "Between the rains"),
      season("rainy", "10-01", "Short rains"),
      season("drier", "01-01", "Between the rains"),
    ],
    source: KENYA,
  },
  {
    country: "KE",
    area: "the Kenyan coast",
    near: [
      [-4.04, 39.67],
      [-4.28, 39.59],
      [-3.22, 40.12],
      [-2.27, 40.9],
    ],
    seasons: [
      season("rainy", "03-01", "Long rains", "May is usually the wettest month."),
      season("drier", "06-01", "After the long rains", "Showers carry on until August."),
      season("rainy", "10-01", "Short rains"),
      season("dry", "01-01", "Between the rains"),
    ],
    source: KENYA,
  },
  {
    country: "ZA",
    area: "Cape Town and the southwestern Cape",
    near: [
      [-33.92, 18.42],
      [-33.93, 18.86],
      [-34.42, 19.24],
      [-33.0, 17.95],
    ],
    seasons: "four",
    rains: [{ name: "Winter rains", from: "06-01", to: "08-31" }],
    source: {
      name: "South African Weather Service",
      url: "https://www.sanews.gov.za/south-africa/call-use-water-sparingly-parts-western-cape-record-lowest-rainfall",
    },
  },
  {
    country: "ZA",
    area: "Johannesburg and most of South Africa",
    near: [
      [-26.2, 28.05],
      [-25.75, 28.19],
      [-24.99, 31.59],
      [-29.86, 31.02],
      [-29.12, 26.21],
      [-23.9, 29.45],
      [-28.74, 24.77],
    ],
    seasons: "four",
    rains: [{ name: "Summer rains", from: "10-01", to: "03-31", note: "Mostly afternoon storms." }],
    source: SAWS,
  },
  {
    country: "ZA",
    area: "South Africa's south coast",
    near: [
      [-34.04, 22.45],
      [-34.04, 23.05],
      [-33.96, 25.6],
      [-33.02, 27.9],
    ],
    seasons: "four",
    source: SAWS,
  },
  {
    country: "MU",
    area: "Mauritius",
    seasons: [
      season("summer", "11-01", "Summer", "Warm and humid, with most of the year's rain."),
      season("autumn", "05-01", "Cooling down"),
      season("winter", "06-01", "Winter", "Mild and fairly dry."),
      season("spring", "10-01", "Warming up"),
    ],
    source: {
      name: "Mauritius Meteorological Services",
      url: "http://metservice.intnet.mu/climate-services/climate-of-mauritius.php",
    },
  },
  {
    country: "SC",
    area: "the Seychelles",
    seasons: [
      season(
        "rainy",
        "11-01",
        "Rainy season",
        "The northwest monsoon. January is usually wettest.",
      ),
      season("between", "04-01", "Changing winds", "Calm and very warm."),
      season(
        "drier",
        "05-01",
        "Southeast trade winds",
        "Cooler and drier, but windy with rough seas.",
      ),
      season("between", "10-01", "Changing winds", "Calm and warm."),
    ],
    source: {
      name: "Seychelles National Meteorological Services",
      url: "https://www.jamstec.go.jp/cindy/materials/Report_from_Seychelles_20111122.pdf",
    },
  },

  // Australia, New Zealand, Pacific
  {
    country: "AU",
    area: "tropical northern Australia",
    near: [
      [-12.46, 130.84],
      [-16.92, 145.77],
      [-19.26, 146.82],
      [-17.96, 122.24],
      [-14.47, 132.27],
      [-12.67, 132.84],
      [-15.77, 128.74],
      [-10.58, 142.22],
    ],
    seasons: [
      season(
        "rainy",
        "10-01",
        "Wet season",
        "Rain builds up slowly; late December to March is wettest.",
      ),
      season("dry", "05-01", "Dry season"),
    ],
    source: {
      name: "Bureau of Meteorology",
      url: "https://www.bom.gov.au/resources/learn-and-explore/climate-knowledge-centre",
    },
  },
  {
    country: "AU",
    area: "Australia",
    near: [
      [-33.87, 151.21],
      [-37.81, 144.96],
      [-27.47, 153.03],
      [-31.95, 115.86],
      [-34.93, 138.6],
      [-42.88, 147.33],
      [-35.28, 149.13],
      [-23.7, 133.88],
      [-25.34, 131.04],
      [-23.38, 150.51],
      [-32.93, 151.78],
      [-28.0, 153.43],
      [-31.95, 141.45],
      [-28.77, 114.61],
      [-23.14, 113.77],
      [-30.75, 121.47],
    ],
    seasons: "four",
    source: BOM,
  },
  {
    country: "NZ",
    area: "New Zealand",
    seasons: "four",
    source: {
      name: "Earth Sciences New Zealand (NIWA)",
      url: "https://niwa.co.nz/climate-and-weather/common-climate-and-weather-terms",
    },
  },
  {
    country: "FJ",
    area: "Fiji",
    seasons: [
      season("rainy", "11-01", "Warm, wet season"),
      season("dry", "05-01", "Cool, dry season"),
    ],
    source: {
      name: "Fiji Meteorological Service",
      url: "https://www.met.gov.fj/media/climate_product_files/Fiji_Climate_Outlook_December_2026.pdf",
    },
  },
  pacificWet("WS", "Samoa"),
  pacificWet("TO", "Tonga", {
    name: "Tonga Meteorological Service",
    url: "https://met.gov.to/wp-content/uploads/2023/06/climate_summary.pdf",
  }),
  pacificWet("VU", "Vanuatu", {
    name: "Vanuatu Meteorology and Geo-Hazards Department",
    url: "https://www.vmgd.gov.vu/learn-more/tropical-cyclone-info",
  }),
  pacificWet("SB", "Solomon Islands", {
    name: "Solomon Islands Meteorological Service",
    url: "https://met.gov.sb/tropical-cyclone-outlook/",
  }),
  pacificWet("CK", "the Cook Islands"),
  pacificWet("NU", "Niue"),
  pacificWet("TK", "Tokelau", PACIFIC, "10-01", "04-01"),
  pacificWet("TV", "Tuvalu", PACIFIC, "12-01", "04-01"),
  pacificWet("NR", "Nauru", PACIFIC, "12-01", "05-01"),
  pacificWet("MH", "the Marshall Islands", PACIFIC, "05-01", "12-01"),
  {
    ...pacificWet("PG", "Port Moresby", PACIFIC, "12-01", "05-01"),
    near: [[-9.44, 147.18]],
    within: 60,
  },
  {
    country: "PW",
    area: "Palau",
    seasons: [
      season("rainy", "05-01", "Wet season"),
      season("drier", "11-01", "Less rainy months", "Rain is still common all year."),
    ],
    source: PACIFIC,
  },
  {
    country: "US",
    area: "Hawaii",
    near: HAWAII,
    within: 400,
    seasons: [
      season(
        "rainy",
        "10-01",
        "Winter, the wetter season",
        "The heaviest rain comes from winter storms. North and east coasts get showers all year.",
      ),
      season("drier", "05-01", "Summer, the drier season"),
    ],
    source: {
      name: "National Weather Service Honolulu",
      url: "https://www.weather.gov/hfo/climate_summary",
    },
  },
];

const JMA_TYPHOONS = {
  name: "Japan Meteorological Agency",
  url: "https://www.data.jma.go.jp/typhoon/statistics/average/average.html",
};
/** The Japanese page counts the whole region's storms, not the ones that reach each country. */
const WIDER_PACIFIC = "Most typhoons in this part of the Pacific come from July to October.";
/** By staff of Vietnam's national forecasting centre, from its 1992-2022 storm records. */
const VIETNAM_STORMS = {
  name: "Vietnam Journal of Marine Science and Technology",
  url: "https://vjs.ac.vn/index.php/jmst/article/download/21326/pdf/2543277745",
};
const IMD_CYCLONES = {
  name: "India Meteorological Department",
  url: "https://rsmcnewdelhi.imd.gov.in/images/pdf/faq.pdf",
};
const NHC = {
  name: "National Hurricane Center",
  url: "https://www.nhc.noaa.gov/climo/",
};

export const STORMS: StormZone[] = [
  {
    countries: ["JP"],
    name: "Typhoon season",
    from: "07-01",
    to: "10-31",
    peak: "August and September",
    source: JMA_TYPHOONS,
  },
  {
    countries: ["TW", "KR"],
    name: "Typhoon season",
    from: "07-01",
    to: "10-31",
    note: WIDER_PACIFIC,
    source: JMA_TYPHOONS,
  },
  {
    countries: ["VN"],
    near: [
      [21.03, 105.85],
      [20.95, 107.07],
      [18.67, 105.69],
      [16.46, 107.59],
      [16.05, 108.2],
    ],
    name: "Typhoon season",
    from: "06-01",
    to: "11-30",
    peak: "August to October",
    note: "Storms reach the north mostly from June to August, and the central coast from September to November.",
    source: VIETNAM_STORMS,
  },
  {
    // Not the far south, which is rarely in a storm's way.
    countries: ["VN"],
    near: [
      [13.78, 109.22],
      [12.24, 109.19],
      [10.93, 108.1],
    ],
    // Not Da Lat, up in the mountains behind this coast.
    within: 80,
    name: "Typhoon season",
    from: "09-01",
    to: "01-31",
    note: "On this coast, storms come late in the year, mostly in December and January.",
    source: VIETNAM_STORMS,
  },
  {
    countries: ["CN"],
    near: [
      [22.54, 114.06],
      [21.27, 110.36],
      [20.04, 110.2],
      [18.25, 109.51],
      [24.48, 118.09],
      [26.07, 119.3],
      [28.0, 120.7],
      [29.87, 121.54],
      [31.23, 121.47],
    ],
    name: "Typhoon season",
    from: "07-01",
    to: "10-31",
    note: WIDER_PACIFIC,
    source: JMA_TYPHOONS,
  },
  {
    countries: ["HK", "MO"],
    name: "Typhoon season",
    from: "05-01",
    to: "11-30",
    peak: "July to September",
    source: {
      name: "Hong Kong Observatory",
      url: "https://www.hko.gov.hk/en/cis/climahk.htm",
    },
  },
  {
    // The months PAGASA calls active; it counts July to October as the peak.
    countries: ["PH"],
    name: "Typhoon season",
    from: "05-01",
    to: "12-31",
    peak: "July to October",
    note: "A typhoon is possible in any month.",
    source: {
      name: "PAGASA",
      url: "https://pubfiles.pagasa.dost.gov.ph/pagasaweb/files/tamss/weather/tcsummary/PAGASA_ARTC_2021_rev1.pdf",
      size: "PDF, 18 MB",
    },
  },
  {
    // The Caribbean, the Gulf and the Atlantic coast.
    countries: [
      ..."AG AI AW BB BL BM BQ BS BZ CU CW DM DO GD GP HN HT JM KN KY LC MF MQ MS NI PR SX TC TT VC VG VI".split(
        " ",
      ),
    ],
    name: "Hurricane season",
    from: "06-01",
    to: "11-30",
    peak: "mid-August to mid-October",
    source: NHC,
  },
  {
    countries: ["US"],
    near: [
      [25.76, -80.19],
      [24.56, -81.78],
      [28.54, -81.38],
      [27.95, -82.46],
      [30.33, -81.66],
      [30.42, -87.22],
      [29.95, -90.07],
      [29.76, -95.37],
      [27.8, -97.4],
      [32.08, -81.09],
      [32.78, -79.93],
      [34.21, -77.89],
    ],
    name: "Hurricane season",
    from: "06-01",
    to: "11-30",
    peak: "mid-August to mid-October",
    source: NHC,
  },
  {
    // Mexico's Caribbean and Gulf coasts, and flat Yucatán, but not the highlands behind them.
    countries: ["MX"],
    near: [
      [21.16, -86.85],
      [20.21, -87.46],
      [20.69, -88.2],
      [20.97, -89.62],
      [18.5, -88.3],
      [19.85, -90.53],
      [18.64, -91.83],
      [18.14, -94.45],
      [19.17, -96.13],
      [20.95, -97.4],
      [22.23, -97.86],
      [23.77, -97.77],
      [25.87, -97.5],
    ],
    within: 80,
    name: "Hurricane season",
    from: "06-01",
    to: "11-30",
    peak: "mid-August to mid-October",
    source: NHC,
  },
  {
    // Mexico's Pacific coast.
    countries: ["MX"],
    near: [
      [22.89, -109.92],
      [24.14, -110.31],
      [26.01, -111.35],
      [24.8, -107.7],
      [23.25, -106.41],
      [21.54, -105.28],
      [20.65, -105.23],
      [19.05, -104.32],
      [17.97, -102.2],
      [17.64, -101.55],
      [16.86, -99.88],
      [15.86, -97.07],
      [16.18, -95.2],
    ],
    within: 80,
    name: "Hurricane season",
    from: "05-15",
    to: "11-30",
    peak: "late June to early October",
    source: NHC,
  },
  {
    countries: ["US"],
    near: HAWAII,
    name: "Hurricane season",
    from: "06-01",
    to: "11-30",
    peak: "July to September",
    source: {
      name: "NOAA Climate Prediction Center",
      url: "https://www.cpc.ncep.noaa.gov/products/Epac_hurr/",
    },
  },
  {
    countries: ["AU"],
    near: [
      [-12.46, 130.84],
      [-16.92, 145.77],
      [-19.26, 146.82],
      [-21.14, 149.19],
      [-17.96, 122.24],
      [-20.31, 118.58],
      [-21.93, 114.13],
    ],
    name: "Cyclone season",
    from: "11-01",
    to: "04-30",
    peak: "January to March",
    source: {
      name: "Bureau of Meteorology",
      url: "https://www.bom.gov.au/climate/cyclones/australia/",
    },
  },
  {
    countries: ["FJ", "WS", "TO", "VU", "CK", "SB", "NC"],
    name: "Cyclone season",
    from: "11-01",
    to: "04-30",
    peak: "January and February",
    source: {
      name: "Fiji Meteorological Service",
      url: "https://www.met.gov.fj/climate-services/2025-26-tc-outlook/",
    },
  },
  {
    countries: ["MU"],
    name: "Cyclone season",
    from: "11-01",
    to: "05-15",
    peak: "January and February",
    source: {
      name: "Mauritius Meteorological Services",
      url: "http://metservice.intnet.mu/climate-services/seasonal-climate-forecast.php",
    },
  },
  {
    countries: ["RE", "MG", "YT", "KM"],
    name: "Cyclone season",
    from: "11-01",
    to: "04-30",
    peak: "January and February",
    source: {
      name: "Météo-France",
      url: "https://www.reunion.gouv.fr/contenu/telechargement/9195/116024/file/Plaquette_EMD_MeteoFrance.pdf",
    },
  },
  {
    countries: ["BD", "IN", "MM", "LK"],
    near: [
      [22.36, 91.78],
      [21.45, 91.97],
      [22.57, 88.36],
      [19.81, 85.83],
      [17.69, 83.22],
      [13.08, 80.27],
      [20.15, 92.9],
      [8.58, 81.23],
    ],
    name: "Cyclone season",
    from: "10-01",
    to: "12-31",
    peak: "November",
    source: IMD_CYCLONES,
  },
  {
    countries: ["BD", "IN", "MM"],
    near: [
      [22.36, 91.78],
      [21.45, 91.97],
      [22.57, 88.36],
      [19.81, 85.83],
      [17.69, 83.22],
      [20.15, 92.9],
    ],
    name: "Cyclone season",
    from: "03-01",
    to: "06-30",
    peak: "May",
    source: IMD_CYCLONES,
  },
];
