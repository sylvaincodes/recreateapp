import { describe, expect, it } from "vitest";
import {
  describeReferenceVideoLimits,
  referenceVideoAccept,
  resolveReferenceVideoLimits,
  validateReferenceVideoMetadata,
  type ReferenceVideoLimits,
} from "./reference-videos.js";

const seedanceMiniLimits: ReferenceVideoLimits = {
  allowedFormats: ["mp4", "mov"],
  allowedResolutions: ["480p", "720p"],
  minDurationSec: 2,
  maxDurationSec: 15,
  maxTotalDurationSec: 15,
  maxVideos: 3,
  minWidth: 300,
  maxWidth: 6000,
  minHeight: 300,
  maxHeight: 6000,
  minAspectRatio: 0.4,
  maxAspectRatio: 2.5,
  maxFileSizeBytes: 50_000_000,
  minFps: 24,
  maxFps: 60,
};

describe("resolveReferenceVideoLimits", () => {
  it("returns null when limits are missing or invalid", () => {
    expect(resolveReferenceVideoLimits(undefined)).toBeNull();
    expect(resolveReferenceVideoLimits({ referenceVideosLimits: null })).toBeNull();
    expect(
      resolveReferenceVideoLimits({
        referenceVideosLimits: { allowedFormats: ["avi"] } as never,
      }),
    ).toBeNull();
  });

  it("parses configured limits", () => {
    expect(
      resolveReferenceVideoLimits({
        referenceVideosLimits: seedanceMiniLimits,
      }),
    ).toEqual(seedanceMiniLimits);
  });
});

describe("validateReferenceVideoMetadata", () => {
  it("accepts valid metadata", () => {
    expect(
      validateReferenceVideoMetadata(seedanceMiniLimits, {
        durationSec: 8,
        width: 1080,
        height: 1920,
        format: "mp4",
        size: 20_000_000,
      }),
    ).toEqual([]);
  });

  it("rejects a 19 second reference video when the limit is 15 seconds", () => {
    const issues = validateReferenceVideoMetadata(seedanceMiniLimits, {
      durationSec: 19,
    });
    expect(issues.map((item) => item.code)).toContain("duration_too_long");
    expect(issues[0].message).toContain("15 seconds");
  });

  it("rejects too-short videos, oversized files, and unsupported formats", () => {
    const issues = validateReferenceVideoMetadata(seedanceMiniLimits, {
      durationSec: 1,
      format: "webm",
      size: 60_000_000,
    });
    expect(issues.map((item) => item.code)).toEqual([
      "duration_too_short",
      "file_too_large",
      "unsupported_format",
    ]);
  });

  it("checks pixel limits when they are configured", () => {
    const issues = validateReferenceVideoMetadata(
      { ...seedanceMiniLimits, maxTotalPixels: 1_000_000 },
      { width: 1080, height: 1920 },
    );
    expect(issues.map((item) => item.code)).toContain("pixels_too_many");
  });

  it("skips validation when limits are not configured", () => {
    expect(
      validateReferenceVideoMetadata(null, { durationSec: 19, format: "avi" }),
    ).toEqual([]);
  });
});

describe("reference video limit helpers", () => {
  it("builds an accept string and a human-readable summary", () => {
    expect(referenceVideoAccept(seedanceMiniLimits)).toBe(
      "video/mp4,video/quicktime",
    );
    expect(describeReferenceVideoLimits(seedanceMiniLimits)).toContain(
      "2–15s",
    );
  });
});
