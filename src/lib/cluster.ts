import { formatKm } from "@/lib/places";

/** A pin's name label, with the distance from the traveller when known. */
export function pinLabel(name: string, km: number | null, starred = false): string {
  const named = starred ? `${name}, starred` : name;
  return km === null ? named : `${named} · ${formatKm(km)}`;
}

/** Map pins act like buttons: only Enter and Space open them. */
export function isActivationKey(key: string): boolean {
  return key === "Enter" || key === " ";
}

/** Greedy screen-space clustering: each unassigned point absorbs its unassigned neighbours. */
export function clusterPoints<T>(
  points: Array<{ id: string; x: number; y: number; item: T }>,
  radiusPx: number,
): Array<{ ids: string[]; x: number; y: number; items: T[] }> {
  const assigned = new Set<string>();
  const clusters: Array<{ ids: string[]; x: number; y: number; items: T[] }> = [];
  for (const seed of points) {
    if (assigned.has(seed.id)) continue;
    const members = points.filter(
      (p) => !assigned.has(p.id) && Math.hypot(p.x - seed.x, p.y - seed.y) <= radiusPx,
    );
    members.forEach((p) => assigned.add(p.id));
    clusters.push({
      ids: members.map((p) => p.id),
      x: members.reduce((sum, p) => sum + p.x, 0) / members.length,
      y: members.reduce((sum, p) => sum + p.y, 0) / members.length,
      items: members.map((p) => p.item),
    });
  }
  return clusters;
}
