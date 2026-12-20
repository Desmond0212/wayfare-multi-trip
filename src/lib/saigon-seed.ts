/**
 * The Saigon Travel Companion's built-in catalogue, copied unchanged from that app
 * (src/data/places.ts) so its backup file can be imported: the backup only stores ids for these
 * places. Facts here were checked for that app; unchecked fields stay empty. Do not edit by hand.
 */
/**
 * Saved recommendations. Facts that have not been verified stay empty.
 * Source links are preserved per recommendation so facts can be checked again.
 */

/** A fixed trip location (hotel, airport) as the Saigon app described it. */
export interface PlaceLocation {
  id: string;
  place: Place;
  name: string;
  address?: string;
  coordinates: Coordinates;
}

export type Category = "cafe" | "attraction" | "shopping" | "food" | "other";

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface PlacePhoto {
  src: string;
  alt: string;
  credit?: string;
  sourceUrl?: string;
  /** The source is a two-panel collage whose left half shows the place: show only that half. */
  crop?: "left-half";
}

/** A business can have more than one independently verified branch. */
export interface PlaceBranch {
  id: string;
  name?: string;
  address?: string;
  coordinates?: Coordinates;
  rating?: number;
  reviewCount?: number;
  openingHours?: string;
  priceRange?: string;
  photo?: PlacePhoto;
  sourceUrls?: string[];
  verifiedOn?: string;
  verificationStatus?: "verified" | "partially-verified" | "unverified";
  statusNote?: string;
  /** Coordinates come from a map centre on the brand's own site, not an exact pin. */
  coordinatesApproximate?: boolean;
}

export interface Place {
  id: string;
  name: string;
  altName?: string;
  category: Category;
  sourceUrl: string;
  sourceLabel: string;
  sourceUrls?: string[];
  note?: string;
  address?: string;
  coordinates?: Coordinates;
  rating?: number;
  reviewCount?: number;
  openingHours?: string;
  /** Estimate text in VND and MYR, only set when verified from a source. */
  priceRange?: string;
  photo?: PlacePhoto;
  branches?: PlaceBranch[];
  verifiedOn?: string;
  verificationStatus?: "verified" | "partially-verified" | "unverified";
  /** Caveats such as conflicting opening hours. */
  statusNote?: string;
  coordinatesApproximate?: boolean;
  custom?: boolean;
}

export const TRIP = {
  city: "Ho Chi Minh City",
  country: "Vietnam",
  dates: "25–27 December 2026",
  travelers: "2 adults",
  hotel: {
    name: "Golden Lunar Hotel – Bui Vien Walking Street",
    address: "175/24 Pham Ngu Lao, Ben Thanh, District 1",
    checkIn: "25 December after 14:00",
    checkOut: "27 December before 12:00",
    coordinates: { lat: 10.7683, lng: 106.69425 } satisfies Coordinates,
    sourceUrl:
      "https://www.searchspot.ai/places/golden-lunar-hotel-bui-vien-walking-street-vietnam",
    verifiedOn: "2026-12-09",
  },
  flights: [
    {
      date: "25 December 2026",
      number: "VietJet VJ826",
      from: "KUL",
      fromTerminal: "Terminal 1",
      depart: "13:35",
      to: "SGN",
      toTerminal: "Terminal 2",
      arrive: "14:30",
    },
    {
      date: "27 December 2026",
      number: "VietJet VJ825",
      from: "SGN",
      fromTerminal: "Terminal 2",
      depart: "09:40",
      to: "KUL",
      toTerminal: "Terminal 1",
      arrive: "12:35",
    },
  ],
  mapCenter: { lat: 10.7769, lng: 106.7009 } satisfies Coordinates,
};

function search(name: string): string {
  return `https://www.google.com/search?${new URLSearchParams({ q: name.toLowerCase() })}`;
}

const V = "2026-12-11";
const TRAVELLER_LINK = "https://share.google/";

const SPINACH = {
  roots: "https://spinach.guide/venues/roots-plant-based-cafe-health-conscious-restaurant-192261/",
  grams21: "https://spinach.guide/venues/21grams-vegetarian-190990/",
  banhMiXanh:
    "https://spinach.guide/venues/banh-mi-xanh-banh-mi-chay-thuong-hang-2b-tran-hung-ao-191502/",
  rauOi: "https://spinach.guide/venues/rau-oi-vegetarian-chay-190808/",
};
const SPINACH_LABEL = "Spinach guide (added for vegetarian meals)";
const R = "2026-12-12";

function mapsAt(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lng}`;
}

const catalog: Array<[string, string, Category, string?]> = [
  ["whose-studio", "Whose Studio Ho Chi Minh", "shopping", `${TRAVELLER_LINK}LBE2csw87GSJTjj1o`],
  [
    "hardy-boys",
    "Hardy Boys Vietnam",
    "shopping",
    "https://www.google.com/search?q=hardy+boys+vietnam",
  ],
  [
    "new-playground",
    "The New Playground Ho Chi Minh",
    "shopping",
    "https://www.google.com/search?q=the+new+playground+ho+chi+minh",
  ],
  ["paradox", "PARADOX Vietnam", "shopping", `${TRAVELLER_LINK}KoeoFbKqSxvaVQMOn`],
  ["lider", "LIDER Ho Chi Minh", "shopping", `${TRAVELLER_LINK}hKLFhtquIEyjE53wO`],
  [
    "rue-miche-edition",
    "Rue Miche L'Édition",
    "shopping",
    "https://www.google.com/search?q=rue+miche+ho+chi+minh",
  ],
  [
    "rue-miche-boutique",
    "Rue Miche Boutique",
    "shopping",
    "https://www.google.com/search?q=rue+miche+ho+chi+minh",
  ],
  [
    "vincom-dong-khoi",
    "Vincom Center Đồng Khởi",
    "shopping",
    "https://www.google.com/search?q=vincom+center+ho+chi+minh",
  ],
  ["67percent", "67PERCENT Flagship Store", "shopping", `${TRAVELLER_LINK}L4A12RfdjHZmyAKSJ`],
  [
    "cafe-apartment",
    "The Cafe Apartment",
    "cafe",
    "https://www.google.com/search?q=cafe+apartment+ho+chi+minh",
  ],
  ["phe-la", "Phê La", "cafe", "https://www.google.com/search?q=phe+la+ho+chi+minh"],
  [
    "little-hanoi-egg-coffee",
    "Little Hanoi Egg Coffee",
    "cafe",
    "https://www.google.com/search?q=little+hanoi+egg+coffee+ho+chi+minh",
  ],
  [
    "workshop-cafe",
    "The Workshop Cafe",
    "cafe",
    "https://www.google.com/search?q=the+workshop+cafe+ho+chi+minh",
  ],
  [
    "trung-nguyen-legend",
    "Trung Nguyên Legend Café",
    "cafe",
    "https://www.google.com/search?q=trung+nguyen+legend+coffee+ho+chi+minh",
  ],
  ["arabica", "% Arabica", "cafe", search("% Arabica Ho Chi Minh")],
  ["saigon-oi", "Saigon Ơi", "cafe", search("Saigon Ơi Ho Chi Minh")],
  ["alenez", "Alenez", "shopping", `${TRAVELLER_LINK}FfMvdvumubtNOPqJw`],
  ["me-go-vap", "Tiệm Cà Phê Mê Gò Vấp", "cafe", `${TRAVELLER_LINK}22NXso1728GxEOsWp`],
  [
    "book-street",
    "Ho Chi Minh City Book Street",
    "attraction",
    "https://www.google.com/search?q=ho+chi+minh+book+street",
  ],
  [
    "cua-tay-market",
    "Cửa Tây Market",
    "attraction",
    "https://www.google.com/search?q=cua+tay+market",
  ],
  ["happy-place", "Happy Place – Mì Chay Đài Loan", "food", `${TRAVELLER_LINK}JwX1Wcc9XFW9IuiFr`],
  ["symbolic", "Symbolic Studio", "shopping", `${TRAVELLER_LINK}WCPTC0aboWx7Of8JL`],
  ["soha-nha-chay", "Soha plant-based Tea & Coffee", "food", `${TRAVELLER_LINK}0FbpFAFfLrvknzmFV`],
  [
    "pi-vegetarian",
    "Prem & Pi Vegetarian Bistro",
    "food",
    "https://www.google.com/search?q=pi+vegetarian+saigon+ho+chi+minh",
  ],
  // Added on 12 Dec 2026 to cover vegetarian meals in the suggested itinerary.
  ["roots-ben-thanh", "Roots Plant-based Cafe – Bến Thành", "food", SPINACH.roots],
  ["21-grams", "21 Grams Vegetarian", "food", SPINACH.grams21],
  ["banh-mi-xanh", "Bánh Mì Xanh (vegan bánh mì)", "food", SPINACH.banhMiXanh],
  ["rau-oi", "Rau Ơi Vegetarian", "food", SPINACH.rauOi],
  // Added on 15 Dec 2026 from the traveller's Google Maps link.
  ["daspace", "Daspace 1", "shopping", `${TRAVELLER_LINK}WgVEzNOZxGzYfBQ8a`],
  // Added on 16 Dec 2026 from the traveller's Google Maps link.
  ["11-garmentory", "11 Garmentory", "shopping", `${TRAVELLER_LINK}pjv7BJoghZhjNhHfG`],
];

const branches: Record<string, PlaceBranch[]> = {
  "whose-studio": [
    {
      id: "le-van-sy",
      name: "Lê Văn Sỹ",
      address: "386/15 Lê Văn Sỹ, Phường 14, Quận 3, Ho Chi Minh City",
      coordinates: { lat: 10.7891196, lng: 106.6773361 },
      rating: 4.3,
      reviewCount: 1142,
      openingHours: "10:00–21:00",
      sourceUrls: [
        "https://whosestudio.vn/pages/he-thong-cua-hang",
        `${TRAVELLER_LINK}LBE2csw87GSJTjj1o`,
        mapsAt(10.7891196, 106.6773361),
      ],
      verifiedOn: V,
    },
    {
      id: "nguyen-van-trang",
      name: "Nguyễn Văn Tráng",
      address: "46 Nguyễn Văn Tráng, Phường Bến Thành, Quận 1, Ho Chi Minh City",
      coordinates: { lat: 10.7709235, lng: 106.6918427 },
      openingHours: "10:00–21:00 daily",
      sourceUrls: [
        `${TRAVELLER_LINK}cU0drF2F2qSOdshKi`,
        "https://esquire.vn/10-dia-diem-mua-sam-moi-cho-cac-tin-do-streetwear/",
        mapsAt(10.7709235, 106.6918427),
      ],
      verifiedOn: V,
    },
  ],
  "hardy-boys": [
    {
      id: "le-van-sy-flagship",
      name: "Lê Văn Sỹ Flagship",
      address: "386/7 Lê Văn Sỹ, Nhiêu Lộc Ward, Ho Chi Minh City",
      coordinates: { lat: 10.788867, lng: 106.677329 },
      rating: 5,
      reviewCount: 1439,
      openingHours: "10:00–22:00 daily",
      sourceUrls: [
        "https://hardyboysworldwide.com/pages/store",
        "https://maps.apple.com/place?place-id=IC9C9371F8A7B3979",
        "https://pinguide.city/places/hardy-boys-vietnam-minimal-versatile/",
      ],
      verifiedOn: V,
    },
  ],
  "new-playground": [
    {
      id: "ly-tu-trong",
      address: "26 Lý Tự Trọng, Bến Nghé, District 1, Ho Chi Minh City",
      coordinates: { lat: 10.7782, lng: 106.70114 },
      rating: 4.3,
      reviewCount: 1743,
      statusNote:
        "Hours differ by source: daily 10:00–21:00 (PinGuide, Oct 2026), 10:00–22:00 weekdays (OpenStreetMap), 10:00–21:30 (Apple Maps). Check before going.",
      sourceUrls: [
        "https://www.waze.com/live-map/directions/vn/ho-chi-minh/thanh-pho-ho-chi-minh/the-new-playground?to=place.ChIJwbgPCkgvdTERr8CnqMwa3co",
        "https://mapcarta.com/N7110722696",
        "https://pinguide.city/district-1/places/the-new-playground/",
      ],
      verifiedOn: V,
    },
  ],
  "67percent": [
    {
      id: "le-thanh-ton-flagship",
      name: "Flagship · 89 Lê Thánh Tôn",
      address: "89 Lê Thánh Tôn, Sài Gòn Ward, Ho Chi Minh City",
      coordinates: { lat: 10.7753292, lng: 106.7003192 },
      rating: 5,
      reviewCount: 1002,
      openingHours: "10:00–22:00 daily",
      sourceUrls: [
        "https://67percent.store/pages/contact",
        `${TRAVELLER_LINK}L4A12RfdjHZmyAKSJ`,
        mapsAt(10.7753292, 106.7003192),
      ],
      verifiedOn: V,
    },
    {
      id: "compound-garment",
      name: "Compound Garment · Nguyễn Công Trứ",
      address: "158/5 Nguyễn Công Trứ, District 1, Ho Chi Minh City",
      coordinates: { lat: 10.7689636, lng: 106.7012376 },
      rating: 4.8,
      reviewCount: 42,
      statusNote:
        "Google Maps lists 09:30–21:00; the brand's contact page lists 10:00–21:00. Check before going.",
      sourceUrls: [
        `${TRAVELLER_LINK}Lkq9xdlVg1SK83WxZ`,
        "https://67percent.club/pages/contact-us",
        mapsAt(10.7689636, 106.7012376),
      ],
      verifiedOn: V,
    },
  ],
  "rue-miche-edition": [
    {
      id: "dong-khoi-edition",
      name: "L’Édition · Union Square",
      address: "LL3 / Basement 3, 171 Đồng Khởi, Sài Gòn Ward, Ho Chi Minh City",
      coordinates: { lat: 10.7763495, lng: 106.7023643 },
      rating: 4.9,
      reviewCount: 839,
      statusNote:
        "Google Maps currently says closes at 21:00; the official Rue Miche page lists 21:30. Confirm hours before visiting.",
      sourceUrls: [
        "https://www.ruemiche.com/about-us",
        "https://www.google.com/maps/search/?api=1&query=10.7763495%2C106.7023643",
      ],
      verifiedOn: "2026-12-09",
    },
  ],
  "rue-miche-boutique": [
    {
      id: "phung-khac-khoan-boutique",
      name: "Boutique",
      address: "9B Phùng Khắc Khoan, Sài Gòn Ward, Ho Chi Minh City",
      coordinates: { lat: 10.7842217, lng: 106.6980123 },
      rating: 4.9,
      reviewCount: 1340,
      openingHours: "10:00–21:30 daily (official Rue Miche listing)",
      sourceUrls: [
        "https://www.ruemiche.com/about-us",
        "https://www.google.com/maps/search/?api=1&query=10.7842217%2C106.6980123",
      ],
      verifiedOn: "2026-12-09",
    },
  ],
  "little-hanoi-egg-coffee": [
    {
      id: "dien-bien-phu",
      name: "Điện Biên Phủ",
      address: "258/1 Điện Biên Phủ, Xuân Hòa Ward (old District 3), Ho Chi Minh City",
      coordinates: { lat: 10.781584796646, lng: 106.68807992745 },
      sourceUrls: ["https://littlehanoi.com.vn/locations"],
      verifiedOn: V,
    },
    {
      id: "ky-con",
      name: "Ký Con",
      address: "169L Ký Con, Bến Thành Ward (old District 1), Ho Chi Minh City",
      coordinates: { lat: 10.768739066138, lng: 106.69717316793 },
      sourceUrls: ["https://littlehanoi.com.vn/locations"],
      verifiedOn: V,
    },
    {
      id: "le-lai",
      name: "Lê Lai",
      address: "212 Lê Lai (upstairs), Bến Thành Ward (old District 1), Ho Chi Minh City",
      coordinates: { lat: 10.768900288244, lng: 106.6900595256 },
      statusNote:
        "Hours differ: 07:00–21:00 daily (OpenStreetMap, May 2026) vs 10:00–22:00 Monday, 08:00–22:00 Tuesday–Sunday (Arrival Guides). Check before going.",
      sourceUrls: [
        "https://littlehanoi.com.vn/locations",
        "https://www.openstreetmap.org/node/10586161922",
      ],
      verifiedOn: V,
    },
    {
      id: "yersin",
      name: "Yersin",
      address: "119/5 Yersin, Bến Thành Ward (old District 1), Ho Chi Minh City",
      coordinates: { lat: 10.769658886651, lng: 106.69593045258 },
      sourceUrls: ["https://littlehanoi.com.vn/locations"],
      verifiedOn: V,
    },
    {
      id: "ly-tu-trong",
      name: "Lý Tự Trọng",
      address: "215 Lý Tự Trọng (3rd floor), Bến Thành Ward, Ho Chi Minh City",
      statusNote: "New branch on the official list (December 2026); no map position published yet.",
      sourceUrls: ["https://littlehanoi.com.vn/locations"],
      verifiedOn: V,
    },
  ],
  arabica: [
    {
      id: "nguyen-du-roastery",
      name: "Nguyễn Du Roastery",
      address:
        "Nguyễn Du Street, next to Saigon Central Post Office, Bến Nghé, District 1, Ho Chi Minh City",
      coordinates: { lat: 10.7794729, lng: 106.7001474 },
      statusNote:
        "The official site lists 06:30–10:30 weekdays and 06:30–11:30 weekends, which other listings contradict (open into the evening). Check before going.",
      sourceUrls: [
        "https://arabica.com/locations",
        "https://arabica.com/design/ho-chi-minh-city-roastery",
      ],
      verifiedOn: V,
    },
    {
      id: "cafe-apartment-room-41",
      name: "Cafe Apartment · Room 41",
      address: "Room 41, 4F, 42 Nguyễn Huệ, District 1, Ho Chi Minh City",
      coordinates: { lat: 10.7740857, lng: 106.7041064 },
      openingHours: "07:00–22:00 Monday–Friday; 07:00–23:00 Saturday–Sunday",
      sourceUrls: ["https://arabica.com/locations"],
      verifiedOn: V,
    },
  ],
  "trung-nguyen-legend": [
    {
      id: "dong-khoi-80",
      name: "80 Đồng Khởi (Cà Phê Thế Giới)",
      address: "80 Đồng Khởi, Sài Gòn Ward, Ho Chi Minh City",
      coordinates: { lat: 10.7757774, lng: 106.7040841 },
      openingHours: "06:30–22:30 daily",
      sourceUrls: [
        "https://trungnguyenlegend.com/wp-content/plugins/superstorefinder-wp/ssf-wp-xml.php",
      ],
      verifiedOn: V,
    },
    {
      id: "hai-ba-trung-349",
      name: "349 Hai Bà Trưng",
      address: "349 Hai Bà Trưng, Ho Chi Minh City",
      coordinates: { lat: 10.7897535, lng: 106.6867958 },
      openingHours: "06:30–22:30 daily",
      sourceUrls: [
        "https://trungnguyenlegend.com/wp-content/plugins/superstorefinder-wp/ssf-wp-xml.php",
        "https://trungnguyenlegend.com/ban-do-khong-gian-ca-phe-nang-luong/",
      ],
      verifiedOn: V,
    },
  ],
  "phe-la": [
    {
      id: "ho-tung-mau",
      name: "Hồ Tùng Mậu",
      address: "125 Hồ Tùng Mậu, Sài Gòn Ward, Ho Chi Minh City",
      coordinates: { lat: 10.7735493, lng: 106.7028386 },
      coordinatesApproximate: true,
      openingHours: "07:00–22:45",
      sourceUrls: [
        "https://phela.vn/he-thong-cua-hang/",
        "https://phela.vn/nt_Location/phe-la-ho-tung-mau/",
      ],
      verifiedOn: V,
    },
    {
      id: "ung-van-khiem",
      name: "Ung Văn Khiêm",
      address: "31 Ung Văn Khiêm, Thạnh Mỹ Tây Ward (old Bình Thạnh), Ho Chi Minh City",
      coordinates: { lat: 10.80938536, lng: 106.71096937 },
      coordinatesApproximate: true,
      openingHours: "07:00–22:15",
      sourceUrls: [
        "https://phela.vn/he-thong-cua-hang/",
        "https://phela.vn/nt_Location/phe-la-31-ung-van-khiem-quan-binh-thanh/",
      ],
      verifiedOn: V,
    },
    {
      id: "truong-dinh-q3",
      name: "Trương Định · District 3",
      address: "115 Trương Định, Xuân Hòa Ward, Ho Chi Minh City",
      coordinates: { lat: 10.78008866, lng: 106.68439307 },
      coordinatesApproximate: true,
      openingHours: "07:00–22:45",
      sourceUrls: [
        "https://phela.vn/he-thong-cua-hang/",
        "https://phela.vn/nt_Location/truong-dinh-q3/",
      ],
      verifiedOn: V,
    },
    {
      id: "hai-ba-trung",
      name: "Hai Bà Trưng",
      address: "125 Hai Bà Trưng, Sài Gòn Ward, Ho Chi Minh City",
      openingHours: "07:00–22:15",
      statusNote: "Location on the brand's map is too uncertain to pin. Use Google Maps search.",
      sourceUrls: [
        "https://phela.vn/he-thong-cua-hang/",
        "https://phela.vn/nt_Location/125-hai-ba-trung/",
      ],
      verifiedOn: V,
    },
  ],
};

const knownDetails: Record<string, Partial<Place>> = {
  "whose-studio": {
    photo: {
      src: "https://pinguide.city/wp-content/uploads/2026/09/whose-studio-andie-pinguide-1.webp",
      alt: "Hanging shop signs for Alfaer, Whose Studio and Whys Blanca on a building in a narrow alley",
      credit: "PinGuide · video still",
      sourceUrl: "https://pinguide.city/places/whose-studio/",
    },
  },
  "roots-ben-thanh": {
    photo: {
      src: "https://rootsplantbasedcafe.com/wp-content/uploads/roots-web/location-benthanh.webp",
      alt: "Inside Roots Bến Thành at 113–115 Lý Tự Trọng: woven pendant lamps, a tall palm, wooden tables and the pastry counter",
      credit: "Roots · official photo",
      sourceUrl: "https://rootsplantbasedcafe.com/ben-thanh/",
    },
    sourceLabel: SPINACH_LABEL,
    address: "113–115 Lý Tự Trọng, Bến Thành Ward (old District 1), Ho Chi Minh City",
    coordinates: { lat: 10.774012, lng: 106.69739 },
    priceRange: "$$ (Spinach)",
    statusNote:
      "Fully vegan. Hours differ: 08:00–22:30 (Spinach) vs 07:30–22:30 (OpenStreetMap). Check before going.",
    sourceUrls: [SPINACH.roots, mapsAt(10.774012, 106.69739)],
    verifiedOn: R,
  },
  "21-grams": {
    sourceLabel: SPINACH_LABEL,
    address: "4th floor, 42 Nguyễn Huệ (The Cafe Apartment), District 1, Ho Chi Minh City",
    coordinates: { lat: 10.774095, lng: 106.704259 },
    openingHours: "10:00–22:00 daily (Spinach, OpenStreetMap)",
    priceRange: "$ (Spinach)",
    statusNote: "Vegetarian with a labelled vegan menu. One guide gives the street number as 44.",
    sourceUrls: [SPINACH.grams21, mapsAt(10.774095, 106.704259)],
    verifiedOn: R,
  },
  "banh-mi-xanh": {
    photo: {
      src: "https://banhmixanh.com/wp-content/uploads/2023/10/tiem-3.jpg",
      alt: "Bánh Mì Xanh shopfront at 2B Trần Hưng Đạo: teal sign over a small yellow vegan bánh mì counter",
      credit: "Bánh Mì Xanh · official photo",
      sourceUrl: "https://banhmixanh.com/tiem/tran-hung-dao/",
    },
    sourceLabel: SPINACH_LABEL,
    address: "Trần Hưng Đạo, Phạm Ngũ Lão area, District 1, Ho Chi Minh City",
    coordinates: { lat: 10.769666, lng: 106.696612 },
    statusNote:
      "Fully vegan. Street number differs: 2B (Spinach) vs 28 (OpenStreetMap). Hours differ: 06:00–22:00 (HappyCow, OpenStreetMap) vs 24 hours (Spinach). The branches at 38 Lê Thị Riêng and 66 Phạm Ngọc Thạch have closed. Check before going.",
    sourceUrls: [SPINACH.banhMiXanh, mapsAt(10.769666, 106.696612)],
    verifiedOn: R,
  },
  "rau-oi": {
    photo: {
      src: "https://assets.zyrosite.com/cdn-cgi/image/format=jpeg,w=1200/dWxONP0a8gh7vO1R/img20250313194752_edited-AzGN6nebPPfoQ023.jpg",
      alt: "Rau Ơi's dining room in the evening: wooden tables, brick walls and a glass wall onto a planted courtyard",
      credit: "Rau Ơi · official photo",
      sourceUrl: "https://www.rauoi.vn/nha-hang-chay-rau-oi-sai-gon",
    },
    sourceLabel: SPINACH_LABEL,
    address: "55/15 Lê Thị Hồng Gấm, District 1, Ho Chi Minh City",
    coordinates: { lat: 10.768605, lng: 106.697948 },
    openingHours: "08:00–21:30 Monday–Saturday; 10:00–21:30 Sunday (Spinach)",
    priceRange: "$ (Spinach)",
    statusNote: "Vegetarian; some dishes contain egg.",
    sourceUrls: [SPINACH.rauOi, mapsAt(10.768605, 106.697948)],
    verifiedOn: R,
  },
  "rue-miche-edition": {
    photo: {
      src: "https://static.wixstatic.com/media/975e2b_16d55b56f1e94408a528875ef2bf0432~mv2.jpg/v1/fill/w_1360%2Ch_2048%2Cal_c%2Cq_90%2Cenc_avif%2Cquality_auto/_HNA0024.jpg",
      alt: "Rue Miche L’Édition at Union Square, from the official grand opening story",
      credit: "Rue Miche · official photo",
      sourceUrl: "https://www.ruemiche.com/news-1-1/rue-miche-l'%C3%A9dition-grand-opening",
    },
  },
  "rue-miche-boutique": {
    photo: {
      src: "https://static.wixstatic.com/media/975e2b_c33b1b370ad04f01b7adf9eb2fdeeb5b~mv2.png/v1/fill/w_980%2Ch_651%2Cal_c%2Cq_90%2Cusm_0.66_1.00_0.01%2Cenc_avif%2Cquality_auto/975e2b_c33b1b370ad04f01b7adf9eb2fdeeb5b~mv2.png",
      alt: "Rue Miche Boutique interior, from Rue Miche’s official 2025 recap",
      credit: "Rue Miche · official photo",
      sourceUrl: "https://www.ruemiche.com/post/rue-miche-wrapped-2025",
    },
  },
  "hardy-boys": {
    photo: {
      src: "https://cdn.shopify.com/s/files/1/0629/4444/4476/files/hbw-store-saigon-shopfront.jpg?width=900",
      alt: "Hardy Boys flagship store at night: glass shopfront with lit oval logo and the number 386/7",
      credit: "Hardy Boys · official photo",
      sourceUrl: "https://hardyboysworldwide.com/pages/store",
    },
  },
  "new-playground": {
    photo: {
      src: "https://kenh14cdn.com/2017/img-5244-1489768465671.jpg",
      alt: "The New Playground entrance at 26 Lý Tự Trọng, photographed for its 2017 opening",
      credit: "Kenh14 · 2017 opening photo",
      sourceUrl:
        "https://kenh14.vn/nhung-hinh-anh-dau-tien-cua-the-new-playground-khu-mua-sam-nam-duoi-long-dat-dau-tien-danh-cho-gioi-tre-sai-gon-20170317234200353.chn",
    },
  },
  paradox: {
    photo: {
      src: "https://pinguide.city/wp-content/uploads/2026/10/the-new-playground-vincom-dong-khoi-gimins-ng-pinguide-2.webp",
      alt: "The PARADOX stall in The New Playground, basement B1 of Vincom Center Đồng Khởi, with its red lit sign above racks of shirts",
      credit: "PinGuide · video still",
      sourceUrl: "https://pinguide.city/district-1/places/the-new-playground-vincom-dong-khoi/",
    },
    address:
      "Basement B1, Vincom Center Đồng Khởi (The New Playground area), Sài Gòn Ward, Ho Chi Minh City",
    coordinates: { lat: 10.7775769, lng: 106.70161 },
    rating: 4.3,
    reviewCount: 62,
    openingHours: "09:30–21:00 daily",
    sourceUrls: [`${TRAVELLER_LINK}KoeoFbKqSxvaVQMOn`, mapsAt(10.7775769, 106.70161)],
    verifiedOn: V,
  },
  lider: {
    address: "07 Tôn Thất Thiệp, Sài Gòn Ward, Ho Chi Minh City",
    coordinates: { lat: 10.7734875, lng: 106.7027113 },
    rating: 4.5,
    reviewCount: 135,
    openingHours: "09:30–22:00 daily",
    sourceUrls: [
      `${TRAVELLER_LINK}hKLFhtquIEyjE53wO`,
      "https://www.lider.vn",
      mapsAt(10.7734875, 106.7027113),
    ],
    verifiedOn: V,
  },
  "phe-la": {
    photo: {
      src: "https://btj.com.vn/wp-content/uploads/2023/08/125-HTM-1024x576.jpg",
      alt: "Phê La tea shop at 125 Hồ Tùng Mậu",
      credit: "BTJ · Hồ Tùng Mậu location",
      sourceUrl:
        "https://btj.com.vn/location/125-d-ho-tung-mau-ben-nghe-quan-1-thanh-pho-ho-chi-minh/",
    },
  },
  "little-hanoi-egg-coffee": {
    photo: {
      src: "https://ak-d.tripcdn.com/images/1mi4q224x94epcm9eEAA4.jpg?proc=source%2Ftrip",
      alt: "Little Hanoi Egg Coffee entrance at 119/5 Yersin",
      credit: "Trip.com traveller photo · Yersin branch",
      sourceUrl: "https://www.trip.com/moments/detail/ho-chi-minh-city-434-135137865/",
    },
  },
  "workshop-cafe": {
    address: "3rd floor (Tầng 2), 27 Ngô Đức Kế, Sài Gòn Ward, Ho Chi Minh City",
    coordinates: { lat: 10.7734764, lng: 106.7056037 },
    statusNote:
      "Hours differ: 08:00–20:30 daily (Vinaspot, 2026) vs 08:00–21:00 (OpenStreetMap, 2016). Check before going.",
    sourceUrls: [
      mapsAt(10.7734764, 106.7056037),
      "https://www.openstreetmap.org/node/4214872992",
      "https://www.vietnam.travel/things-to-do/11-cool-cafes-try-hcmc",
      "https://www.vinaspot.com/en/coffee/workshop",
    ],
    verifiedOn: V,
    photo: {
      src: "https://images.vietnam.travel/inline-images/Cafes%20HCMC-2_0.jpg",
      alt: "The Workshop Coffee's central coffee bar under industrial pendant lamps",
      credit: "Aaron Joel Santos · Vietnam National Authority of Tourism",
      sourceUrl: "https://www.vietnam.travel/things-to-do/11-cool-cafes-try-hcmc",
    },
  },
  "trung-nguyen-legend": {
    photo: {
      src: "https://blog.his-j.com/photos/uncategorized/2020/01/09/img_1123.jpg",
      alt: "Trung Nguyên Legend Café at 80 Đồng Khởi",
      credit: "HIS Japan · Đồng Khởi café photo",
      sourceUrl: "https://blog.his-j.com/hochiminh/2020/01/trung-nguyen-le-48bb.html",
    },
  },
  arabica: {
    photo: {
      src: "https://www.rli.uk.com/wp-content/uploads/2023/02/Arabica-1068x580.jpg",
      alt: "% Arabica’s café at The Cafe Apartment on Nguyễn Huệ",
      credit: "Retail & Leisure International · Vietnam opening photo",
      sourceUrl: "https://www.rli.uk.com/arabica-set-for-vietnam-debut/",
    },
  },
  "saigon-oi": {
    address: "5th floor, 42 Nguyễn Huệ (The Cafe Apartment), District 1, Ho Chi Minh City",
    coordinates: { lat: 10.7741486, lng: 106.7036362 },
    statusNote:
      "Hours seen only in a January 2025 listing (07:00–22:00); one 2026 guide puts the café on floor 2. Check before going.",
    sourceUrls: [
      "https://vietnamcoracle.com/the-cafe-apartment-on-saigons-walking-street",
      "https://silverlandhotels.com/cafe-apartment-saigon-guide/",
    ],
    verifiedOn: V,
    photo: {
      src: "https://kenh14cdn.com/2016/sg6-1476204765735.jpg",
      alt: "Saigon Ơi café inside The Cafe Apartment",
      credit: "Kenh14 · Saigon Ơi café photo",
      sourceUrl:
        "https://kenh14.vn/ngam-mua-o-sai-gon-nhat-dinh-phai-ghe-4-quan-cafe-nay-20161011235949778.chn",
    },
  },
  alenez: {
    address: "25 Đồng Khởi, Sài Gòn Ward, Ho Chi Minh City",
    coordinates: { lat: 10.773338, lng: 106.705805 },
    rating: 5,
    reviewCount: 605,
    openingHours: "09:30–20:30 daily",
    sourceUrls: [
      `${TRAVELLER_LINK}FfMvdvumubtNOPqJw`,
      "https://alenez.com",
      mapsAt(10.773338, 106.705805),
    ],
    verifiedOn: V,
  },
  "me-go-vap": {
    address: "672A50 Phan Văn Trị, Gò Vấp, Ho Chi Minh City",
    coordinates: { lat: 10.8340993, lng: 106.6691143 },
    rating: 4.2,
    reviewCount: 793,
    openingHours: "Open 24 hours",
    priceRange: "₫35,000–69,000 per drink",
    statusNote:
      "Google Maps and two November 2026 guides say open 24 hours; one undated listing says 07:00–22:30.",
    sourceUrls: [
      `${TRAVELLER_LINK}22NXso1728GxEOsWp`,
      "https://mia.vn/cam-nang-du-lich/tiem-ca-phe-me-go-vap-19907",
      mapsAt(10.8340993, 106.6691143),
    ],
    verifiedOn: V,
    photo: {
      src: "https://mia.vn/media/uploads/blog-du-lich/tiem-ca-phe-me-go-vap-10-1768374394.jpg",
      alt: "Tiệm Cà Phê Mê Gò Vấp storefront",
      credit: "MIA.vn · venue photo",
      sourceUrl: "https://mia.vn/cam-nang-du-lich/tiem-ca-phe-me-go-vap-19907",
    },
  },
  daspace: {
    address: "46/13 Trần Quý Khoách, Tân Định, Ho Chi Minh City",
    coordinates: { lat: 10.7934959, lng: 106.6874422 },
    rating: 4.8,
    reviewCount: 557,
    openingHours: "10:00–21:00 daily",
    sourceUrls: [`${TRAVELLER_LINK}WgVEzNOZxGzYfBQ8a`, mapsAt(10.7934959, 106.6874422)],
    verifiedOn: "2026-12-15",
    photo: {
      src: "https://lh3.googleusercontent.com/gps-cs-s/ANWiy9T2eeoi4f4LGqpFOfOJ1qMpsIsWeUkUf0RFcs4ywLch5nfRhJZmC4s7l09bM6z-KthhZPzUjJ9-jTDgkQaOWbLqYIh6IFnwTm9z_G-PxCcrjoKOokBkI7_IaqZPoU68rTYlRTSjNSuPsfQ=w600-h800-k-no",
      alt: "Daspace shopfront at 46/13 Trần Quý Khoách: green DASPACE sign over a glass window with Daspace Saigon stickers",
      credit: "Google Maps · visitor photo",
      sourceUrl: `${TRAVELLER_LINK}WgVEzNOZxGzYfBQ8a`,
    },
  },
  "11-garmentory": {
    address: "117B Nguyễn Đình Chính, Cầu Kiệu, Phú Nhuận, Ho Chi Minh City",
    coordinates: { lat: 10.7950745, lng: 106.6784691 },
    rating: 4.7,
    reviewCount: 1040,
    openingHours: "10:00–21:30 daily",
    sourceUrls: [`${TRAVELLER_LINK}pjv7BJoghZhjNhHfG`, mapsAt(10.7950745, 106.6784691)],
    verifiedOn: "2026-12-16",
    photo: {
      src: "https://lh3.googleusercontent.com/grass-cs/AL4_8WjGQq4rllKRCxlkOj4PIeDkCQOcd0MfK4_WMPr5oWzyGms0AG7FgHrM0IWiBx8ec9GxYXGh1y8tlnYULk2cWK3YtGUTuJi79M8X9pFmJGtVwzsQw3Wx0d1GklgAuAH11IeHx89-Awbum-d9=w600-h800-k-no",
      alt: "11 Garmentory shopfront at 117B Nguyễn Đình Chính: large white 11 GARMENTORY letters above a glass-fronted store, motorbikes parked outside",
      credit: "Google Maps · listing photo",
      sourceUrl: `${TRAVELLER_LINK}pjv7BJoghZhjNhHfG`,
    },
  },
  "cafe-apartment": {
    address: "42 Nguyễn Huệ, District 1, Ho Chi Minh City",
    coordinates: { lat: 10.7741486, lng: 106.7036362 },
    sourceUrls: [
      "https://arabica.com/locations?region=asia",
      "https://www.google.com/maps/search/?api=1&query=10.7741486%2C106.7036362",
    ],
    verifiedOn: "2026-12-09",
    photo: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/04/Saigon_cafe_apartment.jpg/1280px-Saigon_cafe_apartment.jpg",
      alt: "The Cafe Apartment facade at 42 Nguyễn Huệ, photographed in 2018",
      credit: "Tranminhthong124 · CC BY-SA 4.0",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Saigon_cafe_apartment.jpg",
    },
  },
  "book-street": {
    address: "Nguyễn Văn Bình Street, Bến Nghé Ward, District 1, Ho Chi Minh City",
    coordinates: { lat: 10.780963, lng: 106.7000734 },
    rating: 4.6,
    reviewCount: 13245,
    openingHours: "08:00–21:00 daily; until 21:30 Saturday–Sunday",
    sourceUrls: [
      "https://visithcmc.net/en/news/khong-gian-an-tuong-cho-tin-do-yeu-sach",
      "https://www.google.com/maps/search/?api=1&query=10.780963%2C106.7000734",
      "https://vinwonders.com/vi/wonderpedia/news/duong-sach-nguyen-van-binh/",
    ],
    verifiedOn: V,
    photo: {
      src: "https://static.vinwonders.com/production/duong-sach-nguyen-van-binh-banner.jpg",
      alt: "Nguyễn Văn Bình Book Street in Ho Chi Minh City",
      credit: "VinWonders · Book Street guide",
      sourceUrl: "https://vinwonders.com/vi/wonderpedia/news/duong-sach-nguyen-van-binh-sai-gon/",
    },
  },
  "cua-tay-market": {
    altName: "West Gate of Bến Thành Market",
    address: "West gate of Bến Thành Market, Phan Chu Trinh side, Bến Thành Ward, Ho Chi Minh City",
    coordinates: { lat: 10.7722601, lng: 106.6976744 },
    statusNote:
      "Market hours differ by source, from 06:00–18:00 (OpenStreetMap) to 07:00–22:00 with a night market (VinWonders). Check before going.",
    sourceUrls: [
      "https://www.openstreetmap.org/node/2893838361",
      "https://vinwonders.com/vi/wonderpedia/news/cho-ben-thanh-sai-gon/",
    ],
    verifiedOn: V,
    photo: {
      src: "https://ak-d.tripcdn.com/images/1mi6v2234d3kvgkhtA895.jpg?proc=source%2Ftrip",
      alt: "Cửa Tây, the western entrance of Bến Thành Market",
      credit: "Trip.com traveller photo · west gate",
      sourceUrl: "https://www.trip.com/moments/detail/ho-chi-minh-city-434-119781882/",
    },
  },
  "happy-place": {
    photo: {
      src: "https://thuanchay.vn/congdong/wp-content/uploads/2025/08/Nha-hang-chay-Happy-Place-6.jpg",
      alt: "Happy Place shopfront at 143 Cao Đạt: cream sign reading “Tiệm mì chay Đài Loan” above a white awning",
      credit: "Thuần Chay · article photo",
      sourceUrl: "https://thuanchay.vn/congdong/nha-hang-chay-happy-place/",
      crop: "left-half",
    },
    address: "143 Cao Đạt, Chợ Quán Ward (old Ward 1, District 5), Ho Chi Minh City",
    coordinates: { lat: 10.7544754, lng: 106.6837604 },
    rating: 4.6,
    reviewCount: 317,
    openingHours: "08:30–21:30 daily",
    priceRange: "₫1–100,000 per person (Google Maps range)",
    sourceUrls: [`${TRAVELLER_LINK}JwX1Wcc9XFW9IuiFr`, mapsAt(10.7544754, 106.6837604)],
    verifiedOn: V,
  },
  symbolic: {
    address: "118/6 Trần Quang Diệu, Nhiêu Lộc Ward (old District 3), Ho Chi Minh City",
    coordinates: { lat: 10.7899729, lng: 106.6783611 },
    rating: 5,
    reviewCount: 458,
    openingHours: "09:00–22:00 daily",
    sourceUrls: [
      `${TRAVELLER_LINK}WCPTC0aboWx7Of8JL`,
      "https://symbolic.vn",
      mapsAt(10.7899729, 106.6783611),
    ],
    verifiedOn: V,
  },
  "soha-nha-chay": {
    address: "64–66 Trần Hưng Đạo, Bến Thành Ward, Ho Chi Minh City",
    coordinates: { lat: 10.7664356, lng: 106.6937363 },
    rating: 4.7,
    reviewCount: 299,
    statusNote:
      "Google Maps: closed Monday, 10:00–24:00 Tuesday–Sunday. HappyCow lists 10:00–24:00 daily. Check before going on a Monday.",
    sourceUrls: [`${TRAVELLER_LINK}0FbpFAFfLrvknzmFV`, mapsAt(10.7664356, 106.6937363)],
    verifiedOn: V,
  },
  "pi-vegetarian": {
    altName: "Pi Vegetarian Saigon",
    address: "Levels 3 & 4, 187/15 Điện Biên Phủ, Tân Định Ward, Ho Chi Minh City",
    coordinates: { lat: 10.786495, lng: 106.6942548 },
    rating: 4.5,
    reviewCount: 1287,
    statusNote:
      "Pi now runs together with Prem as Prem & Pi Vegetarian Bistro. Hours differ: 10:00–15:00 and 17:00–22:00 (OpenStreetMap) vs 10:00–22:00 daily (Spinach). Check before going.",
    sourceUrls: [
      "https://www.bypremvegetarian.com/reservation",
      "https://www.openstreetmap.org/node/12295997501",
      "https://spinach.guide/venues/prem-pi-vegetarian-bistro-since-2013-189326/",
    ],
    verifiedOn: V,
    photo: {
      src: "https://images.squarespace-cdn.com/content/v1/57334463c6fc086589a9532a/1687088152235-8Q6UKQ7DXCMASYCCC9I7/pibistro-resized-4039.jpg?format=2500w",
      alt: "Pi Vegetarian Bistro dining room and lanterns",
      credit: "Pi Vegetarian Bistro · official gallery photo",
      sourceUrl: "https://www.pivegetariansaigon.com/gallery",
    },
  },
  "vincom-dong-khoi": {
    address: "72 Lê Thánh Tôn and 45A Lý Tự Trọng, Sài Gòn Ward, Ho Chi Minh City",
    coordinates: { lat: 10.7779043, lng: 106.7022087 },
    rating: 4.5,
    reviewCount: 14423,
    openingHours: "10:00–22:00 daily (official mall listing)",
    sourceUrls: [
      "https://vincom.com.vn/vincom-center-dong-khoi/gioi-thieu",
      "https://www.google.com/maps/search/?api=1&query=10.7779043%2C106.7022087",
    ],
    verifiedOn: "2026-12-09",
    photo: {
      src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8c/Vincom_Center.jpg/1280px-Vincom_Center.jpg",
      alt: "Vincom Center in Ho Chi Minh City, photographed in 2018",
      credit: "Christophe95 · CC BY-SA 4.0",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Vincom_Center.jpg",
    },
  },
};

function sourceLabelFor(url: string | undefined): string {
  if (!url) return "Google search";
  if (url.startsWith(TRAVELLER_LINK)) return "Google Maps link from traveller";
  return "Google search supplied by traveller";
}

export const SEED_PLACES: Place[] = catalog.map(([id, name, category, sourceUrl]) => ({
  id,
  name,
  category,
  sourceUrl: sourceUrl ?? search(`${name} Ho Chi Minh City`),
  sourceLabel: sourceLabelFor(sourceUrl),
  ...knownDetails[id],
  verificationStatus:
    branches[id]?.length || knownDetails[id] ? "partially-verified" : "unverified",
  ...(branches[id]
    ? {
        branches: branches[id].map((branch) => ({
          ...branch,
          verificationStatus:
            branch.coordinates && branch.address
              ? ("verified" as const)
              : ("partially-verified" as const),
        })),
      }
    : {}),
}));

/** Fixed trip locations that can start or sit in a day route; they are not saved places. */
function tripPoint(
  id: string,
  name: string,
  address: string,
  coordinates: Coordinates,
  sourceUrl: string,
): PlaceLocation {
  const place: Place = {
    id,
    name,
    category: "other",
    sourceUrl,
    sourceLabel: "Trip details",
    address,
    coordinates,
  };
  return { id, place, name, address, coordinates };
}

export const TRIP_POINTS: Record<"hotel" | "airport", PlaceLocation> = {
  hotel: tripPoint(
    "trip-hotel",
    "Golden Lunar Hotel",
    TRIP.hotel.address,
    TRIP.hotel.coordinates,
    TRIP.hotel.sourceUrl,
  ),
  // OpenStreetMap way 196966087 (Terminal 2 building).
  airport: tripPoint(
    "trip-airport",
    "SGN Terminal 2",
    "Tân Sơn Nhất International Airport, Terminal 2",
    { lat: 10.816797, lng: 106.664325 },
    "https://www.openstreetmap.org/way/196966087",
  ),
};
