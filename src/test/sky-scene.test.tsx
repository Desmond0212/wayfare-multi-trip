import { readFileSync } from "node:fs";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SkyScene } from "@/components/weather/SkyScene";
import type { Sky } from "@/lib/weather";

afterEach(cleanup);

/** What the picture shows, by the classes that src/weather-motion.css draws and moves. */
function drawn(sky: Sky, day = true) {
  const { container, unmount } = render(
    <SkyScene sky={sky} day={day}>
      <p>27°</p>
    </SkyScene>,
  );
  const parts = "sun moon star meteor bird cloud rain snow bolt flash mist".split(" ");
  const found = parts.filter((part) => container.querySelector(`.wx-sky .wx-${part}`));
  unmount();
  return found.join(" ");
}

describe("the banner's sky", () => {
  it.each<[Sky, string, string]>([
    ["clear", "sun bird", "moon star meteor"],
    ["partly", "sun bird cloud", "moon star meteor cloud"],
    ["cloudy", "cloud", "cloud"],
    ["fog", "cloud mist", "cloud mist"],
    ["drizzle", "cloud rain", "cloud rain"],
    ["rain", "cloud rain", "cloud rain"],
    ["showers", "cloud rain", "cloud rain"],
    ["thunder", "cloud rain bolt flash", "cloud rain bolt flash"],
    // Freezing rain falls as rain.
    ["sleet", "cloud rain", "cloud rain"],
    ["snow", "cloud snow", "cloud snow"],
  ])("draws only what the weather has: %s", (sky, byDay, byNight) => {
    expect(drawn(sky)).toBe(byDay);
    expect(drawn(sky, false)).toBe(byNight);
  });

  it("is only a picture to a screen reader, unlike the words on it", () => {
    const { container } = render(
      <SkyScene sky="rain" day>
        <p>27°</p>
      </SkyScene>,
    );
    expect(container.querySelector(".wx-sky")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("27°").closest("[aria-hidden]")).toBeNull();
  });

  it.each(["rain", "snow"] as const)("draws %s as pictures a browser can read", (sky) => {
    const { container } = render(
      <SkyScene sky={sky} day>
        <p>0°</p>
      </SkyScene>,
    );
    const sheets = [...container.querySelectorAll<HTMLElement>(".wx-sheet")];
    expect(sheets).toHaveLength(2);
    for (const sheet of sheets) {
      const [, svg] = sheet.style.backgroundImage.match(/^url\("?data:image\/svg\+xml,(.*?)"?\)$/)!;
      const picture = new DOMParser().parseFromString(decodeURIComponent(svg!), "image/svg+xml");
      expect(picture.querySelector("parsererror")).toBeNull();
      expect(picture.querySelectorAll("rect, circle").length).toBeGreaterThan(4);
    }
  });
});

describe("the weather's motion", () => {
  const css = readFileSync("src/weather-motion.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const start = css.indexOf("@media (prefers-reduced-motion: no-preference) {");
  const end = css.indexOf("\n}\n", start);
  const moving = css.slice(start, end);
  const always = css.slice(0, start) + css.slice(end);

  it("waits for people who like motion", () => {
    expect(start).toBeGreaterThan(0);
    const outside = [...always.matchAll(/animation[\w-]*:\s*([^;]+);/g)].map((m) => m[1]);
    expect(outside.filter((value) => value !== "none")).toEqual([]);
  });

  it("has steps for every movement, and no steps left over", () => {
    const used = [...moving.matchAll(/animation(?:-name)?:\s*(wx-[\w-]+)/g)].map((m) => m[1]!);
    const steps = [...css.matchAll(/@keyframes (wx-[\w-]+)/g)].map((m) => m[1]!);
    expect([...new Set(used)].toSorted()).toEqual(steps.toSorted());
  });

  it("leaves nothing out for people who like it still", () => {
    const scene = readFileSync("src/components/weather/SkyScene.tsx", "utf8");
    const parts = [...scene.matchAll(/\bwx-[a-z][\w-]*/g)].map((m) => m[0]);
    // Used in style values, not as a class.
    const names = new Set([...parts, "wx-rain", "wx-snow"]);
    for (const value of scene.matchAll(/--(wx-[\w-]+)/g)) names.delete(value[1]!);
    expect(names.size).toBeGreaterThan(20);
    const missing = [...names].filter((name) => !new RegExp(`\\.${name}(?![\\w-])`).test(always));
    expect(missing).toEqual([]);
    const still = always.replace(/@keyframes [\w-]+ \{[\s\S]*?\n\}/g, "");
    const hidden = [...still.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, , rules]) =>
        /opacity:\s*0\s*;|display:\s*none|visibility:|transition/.test(rules!),
      )
      .map(([, selector]) => selector!.trim());
    expect(hidden).toEqual([".wx-meteor", ".wx-flash"]);
  });

  it.each(["bolt", "flash"])("never blinks more than three times a second: the %s", (part) => {
    const seconds = Number(moving.match(new RegExp(`animation: wx-${part} ([\\d.]+)s`))![1]);
    const steps = css.match(new RegExp(`@keyframes wx-${part} \\{[\\s\\S]*?\\n\\}`))![0];
    const lit = steps
      .match(/([^{}]*)\{\s*opacity: 1;/g)!
      .join()
      .match(/\d+%/g)!.length;
    expect(lit).toBeGreaterThan(0);
    expect(lit * Math.ceil(1 / seconds)).toBeLessThanOrEqual(3);
  });

  it.each(["star", "bird"])("ends the rounds of every %s together", (part) => {
    const rule = moving.match(new RegExp(`\\.wx-${part} \\{([^}]*)`))![1]!;
    const [round, apart] = rule.match(/[\d.]+(?=s\b)/g)!.map(Number) as [number, number];
    expect((apart * 2) % round).toBeCloseTo(0);
  });

  it("rests while its part is off the screen", () => {
    expect(moving).toMatch(
      /\[data-away\],\s*\[data-away\] \*\s*\{\s*animation-play-state: paused !important;/,
    );
  });
});
