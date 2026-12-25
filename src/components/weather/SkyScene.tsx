/**
 * The weather outside right now, drawn: sun, moon, clouds, rain, snow, fog or a storm behind the
 * words. Only a picture, so screen readers skip it. It moves in src/weather-motion.css. Birds and
 * shooting stars are there for fun; clouds, rain, snow and lightning only when the weather has them.
 */
import type { CSSProperties, ReactNode } from "react";
import type { Sky } from "@/lib/weather";

type Look = "clear" | "cloudy" | "wet" | "storm" | "snow" | "night";

const LOOKS: Record<Sky, Look> = {
  clear: "clear",
  partly: "clear",
  cloudy: "cloudy",
  fog: "cloudy",
  drizzle: "wet",
  rain: "wet",
  showers: "wet",
  thunder: "storm",
  sleet: "snow",
  snow: "snow",
};
const CLOUDS: Record<Sky, number> = {
  clear: 0,
  partly: 2,
  cloudy: 4,
  fog: 2,
  drizzle: 3,
  rain: 3,
  showers: 3,
  thunder: 3,
  sleet: 3,
  snow: 3,
};
/** How many are in each picture that repeats over the sky. */
const DROPS: Partial<Record<Sky, number>> = {
  drizzle: 9,
  rain: 15,
  showers: 18,
  thunder: 17,
  sleet: 15,
};
const FLAKES: Partial<Record<Sky, number>> = { snow: 13 };

/**
 * The nearest cloud first. It's drawn last, in front of the others, and stays about where it is.
 * The others cross the whole sky, each in its own time (seconds).
 */
const CLOUD_SHAPES = [
  { top: "1.4em", right: "1.4em", width: "6.5em", opacity: 0.96, time: 0 },
  { top: "0.4em", right: "5.6em", width: "4.6em", opacity: 0.34, time: 19 },
  { top: "3.4em", right: "6.4em", width: "3.6em", opacity: 0.24, time: 27 },
  { top: "1.7em", right: "11em", width: "3em", opacity: 0.2, time: 23 },
];
/** Down and across in %, and its size in pixels. The big ones sparkle. */
const STARS = [
  [12, 60, 3],
  [30, 91, 9],
  [50, 72, 12],
  [16, 44, 9],
  [7, 52, 2],
  [36, 62, 3],
  [44, 49, 3],
  [58, 86, 3],
  [22, 70, 11],
  [6, 76, 3],
  [47, 80, 2],
  [30, 37, 3],
  [55, 57, 8],
  [27, 53, 2],
] as const;
const style = (values: Record<string, string | number>) => values as CSSProperties;

/** Two steps that together fill a square evenly, without drops or flakes standing in rows. */
const spread = (index: number) => [((index + 0.5) * 0.7549) % 1, ((index + 0.5) * 0.5698) % 1];

/**
 * Rain or snow, near or far. It's one picture that repeats over the sky and falls by its own
 * height, so a downpour is a single moving part instead of a hundred.
 */
function Falling({ kind, count, near }: { kind: "rain" | "snow"; count: number; near: boolean }) {
  const [width, height] = near ? [210, 190] : [150, 130];
  const pieces = Array.from({ length: count }, (_, i) => {
    const [across, down] = spread(i) as [number, number];
    const x = Math.round(5 + across * (width - 10));
    const y = Math.round(5 + down * (height - 30));
    if (kind === "snow")
      return `<circle cx="${x}" cy="${y}" r="${near ? 2 + (i % 3) * 0.7 : 1.2 + (i % 2) * 0.5}"/>`;
    const [thick, long] = near ? [2, 20] : [1.2, 13];
    return `<rect x="${x}" y="${y}" width="${thick}" height="${long}" rx="${thick / 2}" />`;
  });
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" fill="${kind === "rain" ? "url(#d)" : "#fff"}"><linearGradient id="d" x2="0" y2="1"><stop stop-color="#d5e9ff" stop-opacity="0"/><stop offset="1" stop-color="#d5e9ff"/></linearGradient>${pieces.join("")}</svg>`;
  // Brackets too, as not everything that reads styles takes them inside an address.
  const address = encodeURIComponent(picture).replace("(", "%28").replace(")", "%29");
  return (
    <div className={`wx-${kind}`} data-near={near}>
      <span
        className="wx-sheet"
        style={style({
          backgroundImage: `url("data:image/svg+xml,${address}")`,
          "--wx-width": `${width / 16}em`,
          "--wx-height": `${height / 16}em`,
        })}
      />
    </div>
  );
}

function Cloud({
  shape: { time, ...place },
  children,
}: {
  shape: (typeof CLOUD_SHAPES)[number];
  children?: ReactNode;
}) {
  return (
    <div className={time ? "wx-pass" : "wx-near"} style={style({ "--wx-time": `${time}s` })}>
      <svg className="wx-cloud" viewBox="2 4 20 15" style={place}>
        <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
      </svg>
      {children}
    </div>
  );
}

export function SkyScene({ sky, day, children }: { sky: Sky; day: boolean; children: ReactNode }) {
  const look = !day && LOOKS[sky] === "clear" ? "night" : LOOKS[sky];
  const [nearest, ...others] = CLOUD_SHAPES.slice(0, CLOUDS[sky]);
  const falling = (near: boolean) => (
    <>
      {DROPS[sky] && <Falling kind="rain" count={DROPS[sky]} near={near} />}
      {FLAKES[sky] && <Falling kind="snow" count={FLAKES[sky]} near={near} />}
    </>
  );
  return (
    <div className="wx-scene" data-sky={sky} data-look={look}>
      <div className="wx-sky" aria-hidden>
        {look === "clear" && (
          <div className="wx-sun">
            <span className="wx-sun-beams" />
            <span className="wx-sun-glow" />
            <span className="wx-sun-rays" />
            <span className="wx-sun-disc" />
          </div>
        )}
        {look === "night" && (
          <>
            {STARS.map(([top, left, size], i) => (
              <span
                key={left}
                className={size > 4 ? "wx-star wx-big" : "wx-star"}
                style={style({
                  top: `${top}%`,
                  left: `${left}%`,
                  width: size,
                  height: size,
                  "--wx-i": i,
                })}
              />
            ))}
            <span className="wx-meteor" />
            <span className="wx-meteor" />
            <div className="wx-moon">
              <span className="wx-moon-glow" />
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
              </svg>
            </div>
          </>
        )}
        {look !== "clear" && <span className="wx-air" />}
        {sky === "thunder" && <span className="wx-flash" />}
        {falling(false)}
        {others.map((cloud) => (
          <Cloud key={cloud.top} shape={cloud} />
        ))}
        {falling(true)}
        {nearest && (
          <Cloud shape={nearest}>
            {sky === "thunder" && (
              <svg className="wx-bolt" viewBox="0 0 20 26">
                <path d="M12 0 1 15h7l-3 11L19 10h-8z" />
              </svg>
            )}
          </Cloud>
        )}
        {look === "clear" && (
          <div className="wx-flock">
            {[0, 1, 2].map((i) => (
              <svg
                key={i}
                className="wx-bird"
                viewBox="0 0 16 8"
                style={style({
                  top: `${[2.1, 1.5, 2.9][i]}em`,
                  left: `${[0, 1.3, 1.6][i]}em`,
                  "--wx-i": i,
                })}
              >
                <path d="M1 6.5Q4.5 0.5 8 5Q11.5 0.5 15 6.5" />
              </svg>
            ))}
          </div>
        )}
        {sky === "fog" &&
          [4, 22, 40, 56].map((top, i) => (
            <span key={top} className="wx-mist" style={style({ top: `${top}%`, "--wx-i": i })} />
          ))}
      </div>
      {children}
    </div>
  );
}
