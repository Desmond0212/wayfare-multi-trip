import { readFileSync, readdirSync } from "node:fs";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useBarSpace } from "@/hooks/use-bar-space";

const css = readFileSync("src/screen-edges.css", "utf8");

/** The first value of a property in the file, worked out for an inset the phone reports. */
function barWidth(side: "left" | "right", inset: number): number {
  const rule = css.match(new RegExp(`:root \\{[^}]*?--bar-${side}: (clamp\\([^;]*\\));`))![1]!;
  const sum = rule.replaceAll(`env(safe-area-inset-${side}, 0px)`, `${inset}`).replaceAll("px", "");
  const clamp = (low: number, value: number, high: number) => Math.max(low, Math.min(value, high));
  return new Function("clamp", `return ${sum}`)(clamp) as number;
}

describe("the status bar at the side of a foldable", () => {
  it.each(["left", "right"] as const)("is as wide as an iPhone Duo reports on the %s", (side) => {
    expect(barWidth(side, 84)).toBe(84);
  });

  it.each([0, 24, 44, 47, 59, 62, 68])(
    "is nothing on other phones, where a notch at the side takes %i",
    (inset) => {
      expect(barWidth("left", inset)).toBe(0);
      expect(barWidth("right", inset)).toBe(0);
    },
  );
});

describe("screens and panels stay clear of it", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".tsx") && !path.startsWith("test"))
    .map((path) => ({ path, text: readFileSync(`src/${path}`, "utf8") }));
  /** Every run of classes in the app, with the file it's in. */
  const classes = files.flatMap(({ path, text }) =>
    [...text.matchAll(/"([^"\n]*)"|`([^`]*)`/g)].map((m) => ({
      path,
      value: (m[1] ?? m[2])!,
    })),
  );

  it("everything fixed to the screen leaves the bar's space free, except the dimmed backdrops", () => {
    const fixed = classes.filter(({ value }) => /(^|\s)(focus:)?fixed(\s|$)/.test(value));
    expect(fixed.length).toBeGreaterThan(7);
    const missing = fixed.filter(
      ({ path, value }) =>
        !value.includes("--bar-") &&
        !/inset-0 .*bg-black/.test(value) &&
        // Its place is in the list of sides under it, checked below.
        !(path.endsWith("ui/sheet.tsx") && value.startsWith("fixed z-50 gap-4")),
    );
    expect(missing).toEqual([]);
  });

  it("sheets do on whichever side they open", () => {
    const sheet = files.find(({ path }) => path.endsWith("ui/sheet.tsx"))!.text;
    const sides = [...sheet.matchAll(/^\s+(top|bottom|left|right):\s+"([^"]*)"/gm)];
    expect(sides.map((m) => m[1])).toEqual(["top", "bottom", "left", "right"]);
    for (const [, side, value] of sides) {
      if (side !== "right") expect(value).toContain("left-(--bar-left)");
      if (side !== "left") expect(value).toContain("right-(--bar-right)");
      if (side !== "bottom") expect(value).toContain("top-(--bar-top)");
    }
  });

  it("nothing measures the bare screen or its top inset instead", () => {
    const bare = classes.filter(({ value }) =>
      /100vw|100svh|safe-area-inset-(top|left|right)/.test(value),
    );
    expect(bare).toEqual([]);
  });
});

describe("useBarSpace", () => {
  const root = document.documentElement;
  afterEach(() => root.removeAttribute("style"));

  it("is nothing on other phones", () => {
    expect(renderHook(useBarSpace).result.current).toEqual({ top: 0, right: 0, left: 0 });
  });

  it("follows the phone when it's opened, closed or turned", () => {
    root.style.setProperty("--bar-right", "84px");
    const { result } = renderHook(useBarSpace);
    expect(result.current).toEqual({ top: 0, right: 84, left: 0 });
    act(() => {
      root.style.setProperty("--bar-right", "0px");
      root.style.setProperty("--bar-top", "82px");
      window.dispatchEvent(new Event("resize"));
    });
    expect(result.current).toEqual({ top: 82, right: 0, left: 0 });
  });
});
