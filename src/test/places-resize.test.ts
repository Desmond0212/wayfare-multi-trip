import { describe, expect, it } from "vitest";
import { HARD_LIMIT_BYTES, TARGET_BYTES, encodeUnderLimit, fitWithin } from "@/lib/photo-resize";

const blobOf = (size: number) => new Blob([new Uint8Array(size)]);

describe("fitWithin", () => {
  it("shrinks the long side and keeps the shape", () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });

  it("never enlarges", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});

describe("encodeUnderLimit", () => {
  it("stops at the first quality under the target", async () => {
    const tried: number[] = [];
    const result = await encodeUnderLimit(async (_scale, quality) => {
      tried.push(quality);
      return blobOf(quality > 0.7 ? TARGET_BYTES * 2 : TARGET_BYTES - 1);
    });
    expect(tried).toEqual([0.82, 0.72, 0.62]);
    expect(result?.scale).toBe(1);
    expect(result?.blob.size).toBe(TARGET_BYTES - 1);
  });

  it("accepts the smallest under the hard limit when the target can't be met", async () => {
    const result = await encodeUnderLimit(async () => blobOf(HARD_LIMIT_BYTES - 10));
    expect(result).toEqual({ blob: expect.any(Blob), scale: 1 });
  });

  it("tries smaller sizes, then gives up", async () => {
    const shrinks = await encodeUnderLimit(async (scale) =>
      blobOf(scale === 0.5 ? 1000 : HARD_LIMIT_BYTES * 2),
    );
    expect(shrinks?.scale).toBe(0.5);
    expect(await encodeUnderLimit(async () => blobOf(HARD_LIMIT_BYTES * 2))).toBeNull();
  });
});
