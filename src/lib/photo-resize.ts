/**
 * Photos are shrunk on the phone before upload: at most 1600 px on the long side, WebP (JPEG
 * where the browser can't write WebP), aiming for about 150 KB and never above 400 KB, which is
 * the server's limit. Each D1 database holds 500 MB, so small photos mean thousands fit.
 */
export const MAX_SIDE_PX = 1600;
export const TARGET_BYTES = 150 * 1024;
export const HARD_LIMIT_BYTES = 400 * 1024;
const QUALITIES = [0.82, 0.72, 0.62, 0.52, 0.42];

/** Size that fits inside `max` on the long side, keeping the shape; never enlarges. */
export function fitWithin(
  width: number,
  height: number,
  max = MAX_SIDE_PX,
): { width: number; height: number } {
  const long = Math.max(width, height);
  if (long <= max) return { width: Math.round(width), height: Math.round(height) };
  const scale = max / long;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Encodes at falling quality until the result is under the target; if even the lowest quality is
 * over the hard limit, tries again smaller. Returns null when nothing fits.
 */
export async function encodeUnderLimit(
  encode: (scale: number, quality: number) => Promise<Blob | null>,
  { target = TARGET_BYTES, hardLimit = HARD_LIMIT_BYTES } = {},
): Promise<{ blob: Blob; scale: number } | null> {
  for (const scale of [1, 0.75, 0.5]) {
    let smallest: Blob | null = null;
    for (const quality of QUALITIES) {
      const blob = await encode(scale, quality);
      if (!blob) continue;
      if (!smallest || blob.size < smallest.size) smallest = blob;
      if (blob.size <= target) return { blob, scale };
    }
    if (smallest && smallest.size <= hardLimit) return { blob: smallest, scale };
  }
  return null;
}

function canvasBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), type, quality));
}

export class PhotoError extends Error {}

/** Reads, shrinks and re-encodes a picked image. */
export async function resizePhoto(
  file: File,
  limits: { maxSide?: number; target?: number; hardLimit?: number } = {},
): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith("image/")) throw new PhotoError("That file isn't a photo.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, {
      imageOrientation: "from-image",
    } as ImageBitmapOptions);
  } catch {
    throw new PhotoError("This photo couldn't be read. Try a JPEG or PNG.");
  }
  const base = fitWithin(bitmap.width, bitmap.height, limits.maxSide);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new PhotoError("This browser can't resize photos.");

  // Some browsers silently write PNG when asked for WebP; check once.
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const webp = (await canvasBlob(probe, "image/webp", 0.8))?.type === "image/webp";
  const type = webp ? "image/webp" : "image/jpeg";

  let size = base;
  const result = await encodeUnderLimit(async (scale, quality) => {
    size = {
      width: Math.max(1, Math.round(base.width * scale)),
      height: Math.max(1, Math.round(base.height * scale)),
    };
    canvas.width = size.width;
    canvas.height = size.height;
    // A see-through background would turn black as a JPEG, hiding a black QR code completely.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    return canvasBlob(canvas, type, quality);
  }, limits);
  bitmap.close?.();
  if (!result) throw new PhotoError("This photo is too large even after shrinking it.");
  return {
    blob: result.blob,
    width: Math.round(base.width * result.scale),
    height: Math.round(base.height * result.scale),
  };
}
