/** Pictures for the sky and for seasons. Each always has its words next to it. */
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudHail,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudRainWind,
  CloudSnow,
  CloudSun,
  Flower,
  Leaf,
  Moon,
  Snowflake,
  Sun,
  ThermometerSun,
  Umbrella,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { SeasonKind } from "@/lib/seasons";
import { cn } from "@/lib/utils";
import type { Sky } from "@/lib/weather";

const SKY_ICONS: Record<Sky, { icon: LucideIcon; tint: string }> = {
  clear: { icon: Sun, tint: "text-[oklch(0.65_0.15_70)]" },
  partly: { icon: CloudSun, tint: "text-[oklch(0.6_0.12_75)]" },
  cloudy: { icon: Cloud, tint: "text-muted-foreground" },
  fog: { icon: CloudFog, tint: "text-muted-foreground" },
  drizzle: { icon: CloudDrizzle, tint: "text-[oklch(0.52_0.1_235)]" },
  rain: { icon: CloudRain, tint: "text-[oklch(0.48_0.12_245)]" },
  showers: { icon: CloudRainWind, tint: "text-[oklch(0.48_0.12_245)]" },
  thunder: { icon: CloudLightning, tint: "text-[oklch(0.48_0.13_290)]" },
  sleet: { icon: CloudHail, tint: "text-[oklch(0.52_0.09_235)]" },
  snow: { icon: CloudSnow, tint: "text-[oklch(0.55_0.09_235)]" },
};

export function SkyIcon({
  sky,
  day = true,
  className,
}: {
  sky: Sky;
  day?: boolean;
  className?: string;
}) {
  const { icon, tint } = SKY_ICONS[sky];
  const Icon = !day && sky === "clear" ? Moon : !day && sky === "partly" ? CloudMoon : icon;
  return <Icon className={cn("shrink-0", tint, className)} aria-hidden />;
}

const RAINY = "bg-[oklch(0.92_0.04_240)] text-[oklch(0.42_0.11_245)]";
const SUNNY = "bg-[oklch(0.94_0.07_85)] text-[oklch(0.48_0.11_65)]";
const SEASON_ICONS: Record<SeasonKind, { icon: LucideIcon; look: string }> = {
  spring: { icon: Flower, look: "bg-[oklch(0.94_0.04_350)] text-[oklch(0.5_0.13_355)]" },
  summer: { icon: Sun, look: SUNNY },
  autumn: { icon: Leaf, look: "bg-[oklch(0.93_0.05_50)] text-[oklch(0.5_0.13_45)]" },
  winter: { icon: Snowflake, look: "bg-[oklch(0.94_0.03_230)] text-[oklch(0.47_0.09_240)]" },
  rainy: { icon: Umbrella, look: RAINY },
  drier: { icon: CloudSun, look: SUNNY },
  dry: { icon: Sun, look: SUNNY },
  hot: { icon: ThermometerSun, look: "bg-[oklch(0.93_0.05_40)] text-[oklch(0.5_0.15_35)]" },
  cool: { icon: Wind, look: "bg-[oklch(0.94_0.03_190)] text-[oklch(0.43_0.07_195)]" },
  between: { icon: CloudLightning, look: "bg-[oklch(0.93_0.03_290)] text-[oklch(0.45_0.12_290)]" },
  "always-wet": { icon: CloudRainWind, look: RAINY },
  "always-dry": { icon: Sun, look: SUNNY },
};

export function SeasonIcon({ kind, className }: { kind: SeasonKind; className?: string }) {
  const { icon: Icon, look } = SEASON_ICONS[kind];
  return (
    <span
      className={cn("grid size-10 shrink-0 place-items-center rounded-full", look, className)}
      aria-hidden
    >
      <Icon className="size-5" />
    </span>
  );
}
