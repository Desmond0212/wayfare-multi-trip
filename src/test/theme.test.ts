import { readFileSync } from "node:fs";
import { createElement } from "react";
import { act, render, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CATEGORY_STYLE } from "@/components/places/category-style";
import { Toaster } from "@/components/ui/sonner";
import { THEME_KEY, THEME_SCRIPT, followTheme, setTheme } from "@/lib/theme";
import { LAST_USER_KEY, clearTripCopies } from "@/lib/trip-store";

const read = (path: string) => readFileSync(`src/${path}`, "utf8");
type Colour = [number, number, number];

/** Linear sRGB, cut to what a screen can show. */
function rgb(colour: string): Colour {
  if (colour.startsWith("#"))
    return [1, 3, 5].map((at) => {
      const v = parseInt(colour.slice(at, at + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }) as Colour;
  const [l, c, h] = colour.match(/[\d.]+/g)!.map(Number) as Colour;
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ].map((v) => Math.min(1, Math.max(0, v))) as Colour;
}
const light = ([r, g, b]: Colour) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
function contrast(one: string, other: string) {
  const [low, high] = [light(rgb(one)), light(rgb(other))].sort((x, y) => x - y) as [
    number,
    number,
  ];
  return (high + 0.05) / (low + 0.05);
}

const css = read("styles.css");
const SOURCES = import.meta.glob<string>(["/src/components/**/*.tsx", "/src/routes/**/*.tsx"], {
  query: "?raw",
  import: "default",
  eager: true,
});
function tokens(selector: string): Record<string, string> {
  const block = css.slice(css.indexOf(`\n${selector} {`)).split("\n}")[0]!;
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(oklch\([^)]*\));/g)].map((m) => [m[1]!, m[2]!]),
  );
}
const LIGHT = tokens(":root");
const DARK = tokens(".dark");
const THEMES = [
  ["light", LIGHT],
  ["dark", DARK],
] as const;

describe.each(THEMES)("%s colours", (theme, colours) => {
  it.each([
    ["foreground", ["background", "card", "popover", "secondary", "muted", "accent"]],
    ["muted-foreground", ["background", "card", "popover", "secondary", "muted"]],
    ["primary", ["background", "card", "popover", "secondary", "accent"]],
    ["destructive", ["background", "card", "popover"]],
    ["primary-foreground", ["primary"]],
    ["secondary-foreground", ["secondary"]],
    ["accent-foreground", ["accent"]],
    ["clay-foreground", ["clay"]],
    ["destructive-foreground", ["destructive"]],
  ])("reads well: %s", (text, behind) => {
    for (const surface of behind)
      expect([surface, contrast(colours[text]!, colours[surface]!)]).toSatisfy(
        ([, ratio]: [string, number]) => ratio >= 4.5,
      );
  });

  it("shows the clay accent, mostly on icons", () => {
    for (const surface of ["card", "background", "clay-soft"])
      expect(contrast(colours["clay"]!, colours[surface]!)).toBeGreaterThan(3);
  });

  it("shows the weather's icons", () => {
    const icons = read("components/weather/icons.tsx");
    const pick = (text: string, kind: "bg" | "text") => {
      const found = text.match(
        new RegExp(`${theme === "dark" ? "dark:" : '[" ]'}${kind}-\\[(oklch[^\\]]+)\\]`),
      );
      return found![1]!.replaceAll("_", " ");
    };
    const looks = [...icons.matchAll(/"bg-\[oklch[^"]+"/g)].map((m) => m[0]);
    expect(looks).toHaveLength(8);
    for (const look of looks)
      expect(contrast(pick(look, "text"), pick(look, "bg"))).toBeGreaterThan(4.5);
    // A picture beside its words needs 3 to 1.
    const skies = [...icons.matchAll(/tint: ("text-\[oklch[^"]+")/g)].map((m) => m[1]!);
    expect(skies).toHaveLength(8);
    for (const sky of skies)
      for (const surface of ["card", "background"])
        expect(contrast(pick(sky, "text"), colours[surface]!)).toBeGreaterThan(3);
  });
});

it("gives every colour a night version", () => {
  // These belong to the banners, whose text is light in both.
  const banners = ["hero-foreground", "brand-foreground", "brand-glow"];
  const day = Object.keys(LIGHT).filter((name) => !banners.includes(name));
  expect(day.filter((name) => !DARK[name])).toEqual([]);
});

it("is dark grey at night, never green", () => {
  const surfaces = Object.keys(DARK).filter((name) =>
    /^(background|card|popover|secondary|muted|accent|border|input|brand|brand-mid|sidebar|sidebar-(accent|border)|(sidebar-)?primary-foreground)$/.test(
      name,
    ),
  );
  expect(surfaces).toHaveLength(15);
  for (const name of surfaces)
    expect([name, DARK[name]]).toEqual([name, expect.stringMatching(/ 0 0\)$/)]);
  // Hotels and nature may be green, but not dark green; nor may a trip's cover.
  for (const name of ["stay", "nature"])
    expect(Number(DARK[name]!.match(/[\d.]+/)![0])).toBeGreaterThan(0.5);
  expect(css).toMatch(/--gradient-trip: linear-gradient\([^;]*\);/);
  expect(css.match(/--gradient-trip: ([^;]*);/)![1]).not.toMatch(/oklch|#/);
  expect(read("routes/index.tsx")).toMatch(
    /to-\[#1f3326\] dark:via-\[#6f9a68\] dark:to-\[#3c3c3c\]/,
  );
  // Mint that is faded or thinned over grey is dark green too.
  expect(css.split("\n.dark .bg-primary:disabled {")[1]).toMatch(/^\s*background: var\(--input\)/);
  for (const [file, text] of Object.entries(SOURCES))
    for (const [classes] of text.matchAll(
      /"[^"\n]*(?<!hover:)\b(?:bg|border)-primary\/\d+[^"\n]*"/g,
    ))
      expect([file, classes]).toEqual([file, expect.stringMatching(/dark:(bg|border)-/)]);
  // The browser's bars carry on where the page ends.
  const grey =
    parseInt(readFileSync("src/lib/theme.ts", "utf8").match(/dark: "#(..)/)![1]!, 16) / 255;
  expect(((grey + 0.055) / 1.055) ** 2.4).toBeCloseTo(rgb(DARK["background"]!)[0], 3);
});

it("keeps white words readable on every sky and on a trip's header", () => {
  const skies = [...read("weather-motion.css").matchAll(/--wx-(?:from|to): (oklch\([^)]*\));/g)];
  expect(skies).toHaveLength(12);
  for (const [, sky] of skies) expect(contrast("oklch(1 0 0)", sky!)).toBeGreaterThan(4.5);
  for (const [, { brand, "brand-mid": mid }] of THEMES) {
    for (const stop of [brand!, mid!])
      expect(contrast(LIGHT["hero-foreground"]!, stop)).toBeGreaterThan(4.5);
    expect(contrast(LIGHT["brand-foreground"]!, brand!)).toBeGreaterThan(4.5);
  }
});

it("turns the whole map dark, and gives its pins an edge that shows", () => {
  const rule = (selector: string) => css.split(`\n${selector} {`)[1]?.split("}")[0] ?? "";
  // Leaflet's own light grey wins over anything weaker than this.
  expect(rule(".dark .leaflet-container")).toContain("background: var(--muted)");
  expect(rule(".dark .trip-pin")).toContain("border-color: var(--brand-foreground)");
  for (const { pin } of Object.values(CATEGORY_STYLE)) {
    const colour = pin.startsWith("#") ? pin : DARK[pin.match(/--(\w+)/)![1]!]!;
    expect(contrast(LIGHT["brand-foreground"]!, colour)).toBeGreaterThan(3);
  }
  expect(contrast(LIGHT["brand-foreground"]!, DARK["muted"]!)).toBeGreaterThan(3);
});

it("shows short messages in the theme's colours, also after a switch", async () => {
  render(createElement(Toaster));
  act(() => void toast("Copied"));
  const box = () => document.querySelector("[data-sonner-toaster]")!;
  await waitFor(() => expect(box()).toHaveAttribute("data-sonner-theme", "light"));
  act(() => setTheme("dark"));
  expect(box()).toHaveAttribute("data-sonner-theme", "dark");
  act(() => setTheme("light"));
});

describe("choosing a theme", () => {
  const isDark = () => document.documentElement.classList.contains("dark");
  const start = () => new Function(THEME_SCRIPT)();
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.className = "";
    document.head.innerHTML = '<meta name="theme-color" content="#1f3d32">';
  });
  afterEach(() => vi.restoreAllMocks());

  it("starts light, whatever the phone is set to", () => {
    vi.spyOn(window, "matchMedia").mockReturnValue({ matches: true } as MediaQueryList);
    start();
    expect(isDark()).toBe(false);
  });

  it("comes back dark once chosen, and light again after that", () => {
    setTheme("dark");
    expect(isDark()).toBe(true);
    document.documentElement.className = "";
    start();
    expect(isDark()).toBe(true);
    setTheme("light");
    expect(isDark()).toBe(false);
    start();
    expect(isDark()).toBe(false);
  });

  it("gives the browser's bars the same colours", () => {
    const bar = () => document.querySelector("meta")!.content;
    localStorage.setItem(THEME_KEY, "dark");
    // Already before the app itself has started.
    start();
    expect(bar()).toBe("#1b1b1b");
    const stop = followTheme();
    expect(bar()).toBe("#1b1b1b");
    setTheme("light");
    expect(bar()).toBe("#1f3d32");
    stop();
  });

  it("follows a change made in another tab", () => {
    const stop = followTheme();
    const tell = (newValue: string | null, key: string | null = THEME_KEY) =>
      window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
    tell("dark");
    expect(isDark()).toBe(true);
    tell("something", "wayfare:trips");
    expect(isDark()).toBe(true);
    tell(null);
    expect(isDark()).toBe(false);
    stop();
    tell("dark");
    expect(isDark()).toBe(false);
  });

  it("puts dark back when React has drawn the page anew", () => {
    setTheme("dark");
    document.documentElement.className = "";
    followTheme()();
    expect(isDark()).toBe(true);
  });

  it("keeps up with quick taps while the colours spread, and lets a touch end it", async () => {
    // Browsers run the change a moment later, and always, even when the next one cuts it short.
    const changes: { run: () => void; end: () => void; skipTransition: () => void }[] = [];
    const root = document.documentElement;
    root.animate = vi.fn();
    document.startViewTransition = ((run: () => void) => {
      let end = () => {};
      const finished = new Promise<void>((done) => (end = done));
      const change = { run, end, skipTransition: vi.fn() };
      changes.push(change);
      return { ready: Promise.resolve(), finished, skipTransition: change.skipTransition };
    }) as never;
    const at = { x: 10, y: 10 };
    setTheme("dark", at);
    setTheme("light", at);
    expect(changes).toHaveLength(2);
    for (const { run } of changes) run();
    expect(isDark()).toBe(false);
    expect(localStorage.getItem(THEME_KEY)).toBeNull();

    window.dispatchEvent(new Event("pointerdown"));
    expect(changes[1]!.skipTransition).toHaveBeenCalled();
    changes[0]!.end();
    await Promise.resolve();
    await Promise.resolve();
    expect(root).toHaveAttribute("data-theme-switch");
    changes[1]!.end();
    await vi.waitFor(() => expect(root).not.toHaveAttribute("data-theme-switch"));
    // @ts-expect-error jsdom has none of its own.
    delete document.startViewTransition;
  });

  it("still switches when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked");
    });
    setTheme("dark");
    expect(isDark()).toBe(true);
  });

  it("stays after signing out, unlike everything else", () => {
    localStorage.setItem(LAST_USER_KEY, "u1");
    localStorage.setItem("wayfare:trips", "[]");
    setTheme("dark");
    clearTripCopies();
    expect(localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(localStorage.getItem("wayfare:trips")).toBeNull();
  });
});
