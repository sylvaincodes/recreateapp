import { describe, expect, it } from "vitest";
import {
  DEFAULT_REFERENCE_IMAGE_LIMITS,
  describeReferenceImageLimits,
  referenceImageAccept,
  referenceImageFormatFromMimeType,
  resolveReferenceImageLimits,
  validateReferenceImageMetadata,
} from "./reference-images.js";

describe("reference image helpers", () => {
  it("exposes the same limits through acceptance strings and labels", () => {
    expect(referenceImageAccept(DEFAULT_REFERENCE_IMAGE_LIMITS)).toBe(
      "image/jpeg,image/png,image/webp,image/gif",
    );
    expect(describeReferenceImageLimits(DEFAULT_REFERENCE_IMAGE_LIMITS)).toContain(
      "300–6000 × 300–6000 px",
    );
  });

  it("falls back to shared defaults for missing or invalid capabilities", () => {
    expect(resolveReferenceImageLimits(undefined)).toEqual(
      DEFAULT_REFERENCE_IMAGE_LIMITS,
    );
    expect(
      resolveReferenceImageLimits({ referenceImageLimits: null }),
    ).toEqual(DEFAULT_REFERENCE_IMAGE_LIMITS);
    expect(
      resolveReferenceImageLimits({
        referenceImageLimits: { ...DEFAULT_REFERENCE_IMAGE_LIMITS, minWidth: 0 },
      } as any),
    ).toEqual(DEFAULT_REFERENCE_IMAGE_LIMITS);
  });

  it("maps content types to detected formats", () => {
    expect(referenceImageFormatFromMimeType("IMAGE/JPEG")).toBe("jpeg");
    expect(referenceImageFormatFromMimeType("image/avif")).toBeNull();
  });

  it("rejects images that do not meet the limits", () => {
    const issues = validateReferenceImageMetadata(
      {
        width: 202,
        height: 264,
        format: "png",
        mimeType: "image/png",
        size: 1000,
      },
      DEFAULT_REFERENCE_IMAGE_LIMITS,
      "hero",
    );
    expect(issues.map((issue) => issue.code)).toEqual([
      "invalid_width",
      "invalid_height",
    ]);
    expect(issues[0]?.path).toBe("hero");
  });

  it("rejects a format mismatch", () => {
    const issues = validateReferenceImageMetadata(
      {
        width: 600,
        height: 400,
        format: "jpeg",
        mimeType: "image/png",
        size: 1000,
      },
      DEFAULT_REFERENCE_IMAGE_LIMITS,
    );
    expect(issues.map((issue) => issue.code)).toContain("format_mismatch");
  });

  it("accepts a valid image", () => {
    expect(
      validateReferenceImageMetadata(
        {
          width: 600,
          height: 400,
          format: "png",
          mimeType: "image/png",
          size: 1000,
        },
        DEFAULT_REFERENCE_IMAGE_LIMITS,
      ),
    ).toEqual([]);
  });
});
