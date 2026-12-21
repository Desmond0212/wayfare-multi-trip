import type { Category } from "@/lib/model";

/** Colours per category: Tailwind classes for covers and chips, hex for map pins. */
export const CATEGORY_STYLE: Record<Category, { cover: string; pin: string }> = {
  food: { cover: "from-[#e9b27a] to-[#a85a2c]", pin: "#b3592f" },
  cafe: { cover: "from-[#d8c3a5] to-[#7a5536]", pin: "#7a5536" },
  attraction: { cover: "from-[#9cc6d8] to-[#3f6f93]", pin: "#3f6f93" },
  shopping: { cover: "from-[#e9a9b8] to-[#a8486a]", pin: "#a8486a" },
  nature: { cover: "from-[#a8c99a] to-[#3f6b3a]", pin: "#3f6b3a" },
  nightlife: { cover: "from-[#b9a6d8] to-[#56407e]", pin: "#56407e" },
  stay: { cover: "from-[#a9c5bd] to-[#1f4a3d]", pin: "#1f4a3d" },
  transport: { cover: "from-[#c9c9c9] to-[#4f5a60]", pin: "#4f5a60" },
  other: { cover: "from-[#d9d2c0] to-[#6d6a5f]", pin: "#6d6a5f" },
};
