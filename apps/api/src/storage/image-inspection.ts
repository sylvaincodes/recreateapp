import sharp from "sharp";
import type { ReferenceImageFormat } from "@repo/shared";

export const MAX_INSPECTED_IMAGE_PIXELS = 50_000_000;

export function detectImageFormat(
  bytes: Uint8Array,
): ReferenceImageFormat | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "jpeg";
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }

  if (
    bytes.length >= 6 &&
    bytes[0] === 0x47 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    (bytes[3] === 0x38 || bytes[3] === 0x39) &&
    bytes[4] === 0x37 &&
    bytes[5] === 0x61
  ) {
    return "gif";
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }

  return null;
}

export interface InspectedImage {
  format: ReferenceImageFormat;
  width: number;
  height: number;
}

export async function inspectImageBytes(
  bytes: Uint8Array,
): Promise<InspectedImage> {
  const format = detectImageFormat(bytes);
  if (!format) {
    throw new Error("unsupported_image_format");
  }

  const metadata = await sharp(Buffer.from(bytes), {
    limitInputPixels: MAX_INSPECTED_IMAGE_PIXELS,
    failOn: "error",
  }).metadata();

  if (
    !metadata.width ||
    !metadata.height ||
    !Number.isFinite(metadata.width) ||
    !Number.isFinite(metadata.height)
  ) {
    throw new Error("unreadable_image");
  }

  return {
    format,
    width: metadata.width,
    height: metadata.height,
  };
}
