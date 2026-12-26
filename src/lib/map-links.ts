/**
 * Directions in the map app that works where the traveller will be. Google Maps does in most of
 * the world, but not in mainland China, and in South Korea it only has public transport. Every
 * link opens the app when it's installed and a web page when it isn't; none needs a key.
 * Checked in December 2026. Google expects walking and driving in Korea during 2027.
 */
import type { Coordinates, TravelMode } from "@/lib/model";

export interface MapLink {
  app: string;
  url: string;
}

export interface MapPoint {
  coords: Coordinates;
  label: string;
}

/**
 * China's maps use their own grid (GCJ-02), about 500 m off the rest of the world's. Amap reads
 * positions as being on it, so ours have to be moved first. This is the usual public formula.
 */
export function toChinaGrid({ lat, lng }: Coordinates): Coordinates {
  const [x, y] = [lng - 105, lat - 35];
  const wave = (value: number, a: number, b: number) => a * Math.sin((value * Math.PI) / b);
  const shared = (20 * Math.sin(6 * x * Math.PI) + 20 * Math.sin(2 * x * Math.PI)) * (2 / 3);
  const north =
    -100 +
    2 * x +
    3 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x)) +
    shared +
    (wave(y, 20, 1) + wave(y, 40, 3)) * (2 / 3) +
    (wave(y, 160, 12) + wave(y, 320, 30)) * (2 / 3);
  const east =
    300 +
    x +
    2 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x)) +
    shared +
    (wave(x, 20, 1) + wave(x, 40, 3)) * (2 / 3) +
    (wave(x, 150, 12) + wave(x, 300, 30)) * (2 / 3);
  const [axis, flat] = [6378245, 0.00669342162296594];
  const radians = (lat / 180) * Math.PI;
  const bend = 1 - flat * Math.sin(radians) ** 2;
  return {
    lat: lat + (north * 180) / (((axis * (1 - flat)) / bend ** 1.5) * Math.PI),
    lng: lng + (east * 180) / ((axis / Math.sqrt(bend)) * Math.cos(radians) * Math.PI),
  };
}

const six = (n: number) => String(Number(n.toFixed(6)));
/** Names go between commas and slashes in these links, so they can't have any. */
const plain = (label: string) =>
  encodeURIComponent(
    label
      .replace(/[,/|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60),
  );

function google(from: MapPoint | null, to: MapPoint, mode: TravelMode): MapLink {
  const point = ({ coords }: MapPoint) => `${coords.lat}%2C${coords.lng}`;
  const by = { walk: "walking", transit: "transit", drive: "driving" }[mode];
  return {
    app: "Google Maps",
    url:
      "https://www.google.com/maps/dir/?api=1" +
      `${from ? `&origin=${point(from)}` : ""}&destination=${point(to)}&travelmode=${by}`,
  };
}

function amap(from: MapPoint | null, to: MapPoint, mode: TravelMode): MapLink {
  const point = ({ coords, label }: MapPoint) => {
    const { lat, lng } = toChinaGrid(coords);
    return `${six(lng)},${six(lat)},${plain(label)}`;
  };
  const by = { walk: "walk", transit: "bus", drive: "car" }[mode];
  return {
    app: "Amap",
    url:
      `https://uri.amap.com/navigation?${from ? `from=${point(from)}&` : ""}to=${point(to)}` +
      `&mode=${by}&src=wayfare&callnative=1`,
  };
}

/** Baidu always needs a start and a city; it moves our positions onto China's grid itself. */
function baidu(from: MapPoint, to: MapPoint, mode: TravelMode, city: string): MapLink {
  const point = ({ coords, label }: MapPoint) =>
    `latlng:${six(coords.lat)},${six(coords.lng)}%7Cname:${plain(label)}`;
  const by = { walk: "walking", transit: "transit", drive: "driving" }[mode];
  return {
    app: "Baidu Maps",
    url:
      `https://api.map.baidu.com/direction?origin=${point(from)}&destination=${point(to)}` +
      `&mode=${by}&region=${encodeURIComponent(city)}&coord_type=wgs84&output=html` +
      "&src=webapp.wayfare.trips",
  };
}

function kakao(from: MapPoint | null, to: MapPoint, mode: TravelMode): MapLink {
  const point = ({ coords, label }: MapPoint) =>
    `${plain(label)},${six(coords.lat)},${six(coords.lng)}`;
  const by = { walk: "walk", transit: "traffic", drive: "car" }[mode];
  return {
    app: "KakaoMap",
    url: from
      ? `https://map.kakao.com/link/by/${by}/${point(from)}/${point(to)}`
      : `https://map.kakao.com/link/to/${point(to)}`,
  };
}

/** Naver's address for this isn't in its guides, so it never stands alone. It needs a start. */
function naver(from: MapPoint, to: MapPoint, mode: TravelMode): MapLink {
  const point = ({ coords, label }: MapPoint) =>
    `${six(coords.lng)},${six(coords.lat)},${plain(label)},,`;
  const by = { walk: "walk", transit: "transit", drive: "car" }[mode];
  return {
    app: "Naver Map",
    url: `https://map.naver.com/p/directions/${point(from)}/${point(to)}/-/${by}`,
  };
}

/** The apps to open for one way of getting there, best first. */
export function mapLinks({
  countryCode,
  city,
  from,
  to,
  mode,
  fromHere,
}: {
  countryCode: string | undefined;
  city: string | null;
  from: MapPoint;
  to: MapPoint;
  mode: TravelMode;
  /** Start from where the traveller is, which is what they want on the day itself. */
  fromHere: boolean;
}): MapLink[] {
  const start = fromHere ? null : from;
  if (countryCode === "CN") return [amap(start, to, mode), baidu(from, to, mode, city ?? to.label)];
  if (countryCode === "KR")
    return [
      kakao(start, to, mode),
      naver(from, to, mode),
      ...(mode === "transit" ? [google(start, to, mode)] : []),
    ];
  return [google(start, to, mode)];
}
