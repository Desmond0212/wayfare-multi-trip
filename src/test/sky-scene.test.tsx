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
  const parts = ["sun", "moon", "star", "meteor", "bird", "cloud", "rain", "snow", "bolt", "mist"];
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
    ["thunder", "cloud rain bolt", "cloud rain bolt"],
    ["sleet", "cloud rain snow", "cloud rain snow"],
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

  it("draws rain and snow as pictures a browser can read", () => {
    const { container } = render(
      <SkyScene sky="sleet" day>
        <p>0°</p>
      </SkyScene>,
    );
    const sheets = [...container.querySelectorAll<HTMLElement>(".wx-sheet")];
    expect(sheets).toHaveLength(4);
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
});
