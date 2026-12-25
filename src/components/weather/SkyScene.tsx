/**
 * The weather outside right now, drawn: sun, moon, clouds, rain, snow, fog or a storm behind the
 * words. Only a picture, so screen readers skip it. It moves in src/weather-motion.css.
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
  cloudy: 3,
  fog: 2,
  drizzle: 2,
  rain: 3,
  showers: 3,
  thunder: 3,
  sleet: 3,
  snow: 2,
};
const DROPS: Partial<Record<Sky, number>> = {
  drizzle: 12,
  rain: 20,
  showers: 26,
  thunder: 22,
  sleet: 9,
};
const FLAKES: Partial<Record<Sky, number>> = { sleet: 9, snow: 22 };

/** The nearest cloud first. It's drawn last, in front of the others. */
const CLOUD_SHAPES = [
  { top: "1.4em", right: "1.4em", width: "6.5em", opacity: 0.96 },
  { top: "0.4em", right: "5.6em", width: "4.6em", opacity: 0.3 },
  { top: "3.6em", right: "6.4em", width: "3.8em", opacity: 0.2 },
];
const STARS = [
  [12, 62],
  [28, 88],
  [52, 70],
  [18, 45],
  [66, 90],
  [74, 58],
  [40, 52],
  [84, 76],
] as const;

/** Two steps that together fill a square evenly, without drops or flakes standing in rows. */
const ACROSS = 75.49;
const DOWN = 56.98;
const spread = (index: number, step: number) => ((index + 0.5) * step) % 100;
const style = (values: Record<string, string | number>) => values as CSSProperties;

export function SkyScene({ sky, day, children }: { sky: Sky; day: boolean; children: ReactNode }) {
  const look = !day && LOOKS[sky] === "clear" ? "night" : LOOKS[sky];
  return (
    <div className="wx-scene" data-sky={sky} data-look={look}>
      <div className="wx-sky" aria-hidden>
        {look === "clear" && (
          <div className="wx-sun">
            <span className="wx-sun-glow" />
            <span className="wx-sun-rays" />
            <span className="wx-sun-disc" />
          </div>
        )}
        {look === "night" && (
          <>
            {STARS.map(([top, left], i) => (
              <span
                key={left}
                className="wx-star"
                style={style({ top: `${top}%`, left: `${left}%`, "--wx-i": i })}
              />
            ))}
            <svg className="wx-moon" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
            </svg>
          </>
        )}
        {Array.from({ length: DROPS[sky] ?? 0 }, (_, i) => (
          <span
            key={`drop-${i}`}
            className="wx-drop"
            style={style({
              left: `${spread(i, ACROSS)}%`,
              "--wx-rest": spread(i, DOWN),
              "--wx-time": `${(sky === "drizzle" ? 1.5 : 0.8) + (i % 5) * 0.09}s`,
            })}
          />
        ))}
        {Array.from({ length: FLAKES[sky] ?? 0 }, (_, i) => (
          <span
            key={`flake-${i}`}
            className="wx-flake"
            style={style({
              left: `${spread(i, ACROSS)}%`,
              width: `${3 + (i % 3) * 1.5}px`,
              height: `${3 + (i % 3) * 1.5}px`,
              opacity: 0.6 + (i % 3) * 0.2,
              "--wx-rest": spread(i, DOWN),
              "--wx-time": `${6 + (i % 4) * 1.1}s`,
            })}
          />
        ))}
        {sky === "thunder" && <span className="wx-flash" />}
        {CLOUD_SHAPES.slice(0, CLOUDS[sky])
          .reverse()
          .map((cloud, i) => (
            <svg
              key={cloud.top}
              className="wx-cloud"
              viewBox="2 4 20 15"
              style={style({ ...cloud, "--wx-i": i })}
            >
              <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
            </svg>
          ))}
        {sky === "thunder" && (
          <svg className="wx-bolt" viewBox="0 0 20 26">
            <path d="M12 0 1 15h7l-3 11L19 10h-8z" />
          </svg>
        )}
        {sky === "fog" &&
          [10, 32, 54].map((top, i) => (
            <span key={top} className="wx-mist" style={style({ top: `${top}%`, "--wx-i": i })} />
          ))}
      </div>
      {children}
    </div>
  );
}
