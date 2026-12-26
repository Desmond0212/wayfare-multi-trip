import { readFileSync, readdirSync } from "node:fs";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useBarSpace } from "@/hooks/use-bar-space";

const edges = readFileSync("src/screen-edges.css", "utf8");
const styles = readFileSync("src/styles.css", "utf8");
const line = (text: string) => text.replace(/\s+/g, " ").trim();

type Size = [width: number, height: number];
/** A list of "(min-width: 1px) and (max-height: 2px)" conditions, for a screen of this size. */
function matches(query: string, [width, height]: Size): boolean {
  return query.split(",").some((all) => {
    const parts = [...all.matchAll(/\((min|max)-(width|height): ([\d.]+)px\)/g)];
    expect(parts.length, all).toBeGreaterThan(0);
    return parts.every(([, limit, side, px]) => {
      const size = side === "width" ? width : height;
      return limit === "min" ? size >= Number(px) : size <= Number(px);
    });
  });
}

const upright: Size[] = [
  [320, 568],
  [360, 640],
  [360, 780],
  [375, 667],
  [390, 844],
  [402, 874],
  [412, 915],
  [440, 956],
  [480, 1000],
];
/** Ordinary phones held both ways, with and without a browser's own bars. */
const phones: Size[] = upright.flatMap(([w, h]) => [
  [w, h],
  [w, h - 180],
  [h, w],
  [h, w - 60],
]);
const larger: Size[] = [
  [673, 841],
  [690, 829],
  [744, 1133],
  [820, 1180],
  [852, 883],
  [1280, 800],
];
/** An iPhone Duo closed, on iOS 27.1 and 27.3, upright and on its side. */
const duoClosed: Size[] = [
  [466, 657],
  [466, 678],
  [678, 445],
  [678, 466],
];
const duoOpenWide: Size = [951, 669];
const duoOpenTall: Size[] = [
  [669, 869],
  [669, 930],
  [669, 951],
];

/** What a variable of the first block comes to, for an inset the phone reports. */
function worked(name: string, inset: number, block: string): number {
  const rule = block.match(new RegExp(`--${name}: (clamp\\([^;]*\\));`))![1]!;
  const sum = rule.replace(/env\(safe-area-inset-\w+, 0px\)/g, `${inset}`).replaceAll("px", "");
  const clamp = (low: number, value: number, high: number) => Math.max(low, Math.min(value, high));
  return new Function("clamp", `return ${sum}`)(clamp) as number;
}
const [always, open, openTall] = edges.split("@media (min-width: 600px)") as [
  string,
  string,
  string,
];
const condition = (block: string) => `(min-width: 600px)${block.slice(0, block.indexOf("{"))}`;

describe("the status bar at the side of a foldable", () => {
  it("has its rules in the app's stylesheet", () => {
    expect(styles).toContain('@import "./screen-edges.css";');
  });

  it("is as wide as an iPhone Duo reports, on either side", () => {
    expect(worked("bar-left", 84, always)).toBe(84);
    expect(worked("bar-right", 84, always)).toBe(84);
  });

  it.each([0, 24, 44, 47, 59, 62, 68])(
    "is nothing on other phones, where a notch at the side takes %i",
    (inset) => {
      expect(worked("bar-left", inset, always)).toBe(0);
      expect(worked("bar-right", inset, always)).toBe(0);
    },
  );

  it("a narrower camera at the side counts only on open foldables and tablets", () => {
    const query = condition(open);
    for (const size of [duoOpenWide, ...duoOpenTall, ...larger])
      expect(matches(query, size), `${size}`).toBe(true);
    for (const size of phones) expect(matches(query, size), `${size}`).toBe(false);
  });

  it("the row at the top counts only on an open Duo held upright", () => {
    const query = condition(openTall);
    for (const size of duoOpenTall) expect(matches(query, size), `${size}`).toBe(true);
    for (const size of [...phones, ...duoClosed, duoOpenWide])
      expect(matches(query, size), `${size}`).toBe(false);
    expect([24, 32].map((inset) => worked("bar-top", inset, openTall))).toEqual([0, 0]);
    expect([61, 82].map((inset) => worked("bar-top", inset, openTall))).toEqual([61, 82]);
  });
});

describe("layouts for the room that's left", () => {
  const variant = (name: string) =>
    line(styles.match(new RegExp(`@custom-variant ${name} \\{\\s*@media ([^{]*)\\{`))![1]!);

  it("the classes and the scripts choose two panes at the same sizes", () => {
    const hook = readFileSync("src/hooks/use-wide.ts", "utf8");
    expect(hook).toContain(`"${variant("sm")}"`);
  });

  it("low is a phone held sideways, for the classes and the scripts", () => {
    const hook = readFileSync("src/hooks/use-wide.ts", "utf8");
    expect(hook).toContain(`"${variant("low")}"`);
    const sideways: Size[] = [
      [568, 320],
      [667, 375],
      [844, 390],
      [844, 340],
      [956, 440],
      [678, 445],
      [678, 466],
    ];
    for (const size of sideways) expect(matches(variant("low"), size), `${size}`).toBe(true);
    for (const size of [...upright, ...larger, duoOpenWide, ...duoOpenTall, [466, 678]] as Size[])
      expect(matches(variant("low"), size), `${size}`).toBe(false);
  });

  it("tight is only for an open foldable with two narrow panes", () => {
    const tablets: Size[] = [
      [744, 1133],
      [820, 1180],
      [1180, 820],
    ];
    for (const size of [...phones, ...duoClosed, duoOpenWide, ...tablets])
      expect(matches(variant("tight"), size), `${size}`).toBe(false);
    for (const size of [...duoOpenTall, [673, 841], [690, 829]] as Size[])
      expect(matches(variant("tight"), size), `${size}`).toBe(true);
  });

  it.each([
    ["sm", 640],
    ["xs", 400],
  ])("%s starts at %i px everywhere but on a closed Duo", (name, from) => {
    for (const size of [...phones, ...larger, duoOpenWide, ...duoOpenTall])
      expect(matches(variant(name), size), `${size}`).toBe(size[0] >= from);
    const narrow = duoClosed.filter(([w, h]) => (name === "sm" ? w > h : w < h));
    for (const size of narrow) expect(matches(variant(name), size), `${size}`).toBe(false);
  });
});

describe("screens and panels stay clear of it", () => {
  const files = readdirSync("src", { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".tsx") && !path.startsWith("test"))
    .map((path) => ({ path, text: readFileSync(`src/${path}`, "utf8") }));
  const textOf = (path: string) => files.find((file) => file.path.endsWith(path))!.text;
  /** Every run of classes in the app, with the file it's in. */
  const classes = files.flatMap(({ path, text }) =>
    [...text.matchAll(/"([^"\n]*)"|`([^`]*)`/g)].map((m) => ({ path, value: (m[1] ?? m[2])! })),
  );
  const fixed = classes.filter(({ value }) => /(^|\s)(focus:)?fixed(\s|$)/.test(value));

  it("everything fixed to the screen leaves the bar's space free, except the dimmed backdrops", () => {
    expect(fixed.length).toBeGreaterThan(7);
    const missing = fixed.filter(({ path, value }) => {
      if (value.includes("bg-black")) return false;
      // Its place is in the list of sides under it, checked below.
      if (path.endsWith("ui/sheet.tsx") && value.startsWith("fixed z-50 gap-4")) return false;
      const both = value.includes("--bar-left") && value.includes("--bar-right");
      return /inset-x-0|w-\[[^\s]*--page-width/.test(value) ? !both : !value.includes("--bar-");
    });
    expect(missing).toEqual([]);
  });

  it("what's fixed to the bottom finds the real bottom", () => {
    const low = fixed.filter(({ value }) => /(^|\s)(bottom-|inset-0|inset-y-0)/.test(value));
    expect(low.length).toBeGreaterThan(5);
    expect(low.filter(({ value }) => !value.includes("--floor"))).toEqual([]);
  });

  it("is left free by the error screen, which stands in for the whole app", () => {
    const root = readFileSync("src/routes/__root.tsx", "utf8");
    const screen = root
      .slice(root.indexOf("function ErrorComponent"))
      .match(/className="([^"]*)"/)!;
    expect(screen[1]).toMatch(
      /pl-\[calc\(1rem\+var\(--bar-left\)\)\] pr-\[calc\(1rem\+var\(--bar-right\)\)\]/,
    );
  });

  it("sheets do on whichever side they open", () => {
    const sides = [
      ...textOf("ui/sheet.tsx").matchAll(/^\s+(top|bottom|left|right):\s+"([^"]*)"/gm),
    ];
    expect(sides.map((m) => m[1])).toEqual(["top", "bottom", "left", "right"]);
    for (const [, side, value] of sides) {
      if (side !== "right") expect(value).toContain("left-(--bar-left)");
      if (side !== "left") expect(value).toContain("right-(--bar-right)");
      if (side !== "bottom") expect(value).toContain("top-(--bar-top)");
      if (side !== "top") expect(value).toContain("bottom-(--floor)");
    }
  });

  it("a sheet from the bottom is never taller than the screen", () => {
    const sheets = files.flatMap(({ path, text }) =>
      [...text.matchAll(/<SheetContent\s[^>]*side="bottom"[^>]*>/g)].map((m) => ({
        path,
        tag: m[0],
      })),
    );
    expect(sheets.length).toBeGreaterThan(4);
    expect(sheets.filter(({ tag }) => !tag.includes("max-h-"))).toEqual([]);
  });

  it("no other width is met by a closed Duo alone", () => {
    const own = classes.flatMap(({ value }) => value.match(/\S*\bmin-\[\d+px\]:\S*/g) ?? []);
    const between = own.filter((name) => {
      const from = Number(name.match(/min-\[(\d+)px\]/)![1]);
      return from >= 400 && from <= 466;
    });
    expect(between.length).toBeGreaterThan(0);
    expect(between.filter((name) => !name.startsWith("xs:"))).toEqual([]);
  });

  it("menus and pop-ups are placed with that space in mind", () => {
    expect(textOf("ui/popover.tsx")).toContain("collisionPadding={useBarSpace()}");
    expect(textOf("ui/dropdown-menu.tsx")).toContain("collisionPadding={useBarSpace()}");
    expect(textOf("ui/dropdown-menu.tsx")).toContain("collisionPadding={space}");
  });

  it("menus and pop-ups are never higher than the room they have", () => {
    const boxes = classes.filter(
      ({ path, value }) =>
        /ui\/(popover|dropdown-menu)\.tsx$/.test(path) && value.startsWith("z-50"),
    );
    expect(boxes).toHaveLength(3);
    for (const { value } of boxes) {
      expect(value).toMatch(/max-h-[[(](var\()?--radix-[\w-]+-content-available-height/);
      expect(value).toContain("overflow-y-auto");
    }
  });

  it("nothing measures the bare screen or its insets instead", () => {
    const bare = classes.filter(
      ({ value }) =>
        /100[sdl]?v[wh]|-(screen|svh|dvh|lvh)(\s|$)|safe-area-inset-(top|left|right)/.test(value) &&
        !value.includes("100dvh-2rem-var(--bar-top)"),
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
