import { describe, expect, it } from "vitest";
import {
  createModelSchema,
  referenceImageLimitsSchema,
  type ReferenceImageLimits,
} from "./index.js";

const validLimits: ReferenceImageLimits = {
  minWidth: 300,
  maxWidth: 6000,
  minHeight: 300,
  maxHeight: 6000,
  minAspectRatio: 0.4,
  maxAspectRatio: 2.5,
  maxFileSizeBytes: 30_000_000,
  allowedFormats: ["jpeg", "png", "webp", "gif"],
};

const baseModel = {
  providerKey: "KIE" as const,
  modelId: "bytedance/seedance-2-mini",
  displayName: "Seedance 2 Mini",
};

describe("referenceImageLimits schema", () => {
  it("accepts valid limits", () => {
    expect(referenceImageLimitsSchema.safeParse(validLimits).success).toBe(true);
  });

  it("rejects unknown keys", () => {
    const result = referenceImageLimitsSchema.safeParse({
      ...validLimits,
      maxImages: 9,
    });
    expect(result.success).toBe(false);
  });

  it("rejects inverted ranges", () => {
    expect(
      referenceImageLimitsSchema.safeParse({
        ...validLimits,
        minWidth: 6001,
      }).success,
    ).toBe(false);
    expect(
      referenceImageLimitsSchema.safeParse({
        ...validLimits,
        minHeight: 6001,
      }).success,
    ).toBe(false);
    expect(
      referenceImageLimitsSchema.safeParse({
        ...validLimits,
        minAspectRatio: 3,
      }).success,
    ).toBe(false);
  });

  it("rejects unsupported formats and empty format lists", () => {
    expect(
      referenceImageLimitsSchema.safeParse({
        ...validLimits,
        allowedFormats: ["avif"],
      }).success,
    ).toBe(false);
    expect(
      referenceImageLimitsSchema.safeParse({
        ...validLimits,
        allowedFormats: [],
      }).success,
    ).toBe(false);
  });
});

describe("createModelSchema capabilities", () => {
  it("accepts capabilities with valid referenceImageLimits", () => {
    const result = createModelSchema.safeParse({
      ...baseModel,
      capabilities: {
        mode: "VIDEO_TO_VIDEO",
        referenceImageLimits: validLimits,
      },
    });
    expect(result.success).toBe(true);
  });

  it("accepts capabilities without referenceImageLimits", () => {
    const result = createModelSchema.safeParse({
      ...baseModel,
      capabilities: { mode: "TEXT_TO_VIDEO", promptField: "prompt" },
    });
    expect(result.success).toBe(true);
  });

  it("rejects invalid referenceImageLimits inside capabilities", () => {
    const result = createModelSchema.safeParse({
      ...baseModel,
      capabilities: {
        mode: "VIDEO_TO_VIDEO",
        referenceImageLimits: { ...validLimits, minWidth: 0 },
      },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) =>
        issue.path.includes("referenceImageLimits"),
      )).toBe(true);
    }
  });
});
