import type { Category } from "@/lib/model";

/**
 * Colours per category: Tailwind classes for covers, CSS colours for map pins. The two greens are
 * tokens in src/styles.css, lighter at night, when nothing is dark green.
 */
export const CATEGORY_STYLE: Record<Category, { cover: string; pin: string }> = {
  food: { cover: "from-[#e9b27a] to-[#a85a2c]", pin: "#b3592f" },
  cafe: { cover: "from-[#d8c3a5] to-[#7a5536]", pin: "#7a5536" },
  attraction: { cover: "from-[#9cc6d8] to-[#3f6f93]", pin: "#3f6f93" },
  shopping: { cover: "from-[#e9a9b8] to-[#a8486a]", pin: "#a8486a" },
  nature: { cover: "from-[#a8c99a] to-(--nature)", pin: "var(--nature)" },
  nightlife: { cover: "from-[#b9a6d8] to-[#56407e]", pin: "#56407e" },
  stay: { cover: "from-[#a9c5bd] to-(--stay)", pin: "var(--stay)" },
  transport: { cover: "from-[#c9c9c9] to-[#4f5a60]", pin: "#4f5a60" },
  other: { cover: "from-[#d9d2c0] to-[#6d6a5f]", pin: "#6d6a5f" },
};
