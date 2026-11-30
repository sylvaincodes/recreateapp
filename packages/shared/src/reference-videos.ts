import { z } from "zod";

export const referenceVideoFormats = ["mp4", "mov", "mkv", "webm"] as const;
export type ReferenceVideoFormat = (typeof referenceVideoFormats)[number];

/**
 * Per-model limits for reference videos. Only models with verified provider
 * documentation should set these; absent limits mean no assumptions are made.
 */
export const referenceVideoLimitsSchema = z
  .strictObject({
    allowedFormats: z.array(z.enum(referenceVideoFormats)).min(1),
    allowedResolutions: z.array(z.string().min(1)).min(1).optional(),
    minDurationSec: z.number().positive().optional(),
    maxDurationSec: z.number().positive().optional(),
    maxTotalDurationSec: z.number().positive().optional(),
    maxVideos: z.number().int().positive().optional(),
    minWidth: z.number().int().positive().optional(),
    maxWidth: z.number().int().positive().optional(),
    minHeight: z.number().int().positive().optional(),
    maxHeight: z.number().int().positive().optional(),
    minAspectRatio: z.number().positive().optional(),
    maxAspectRatio: z.number().positive().optional(),
    minTotalPixels: z.number().int().positive().optional(),
    maxTotalPixels: z.number().int().positive().optional(),
    maxFileSizeBytes: z.number().int().positive().optional(),
    minFps: z.number().positive().optional(),
    maxFps: z.number().positive().optional(),
  })
  .superRefine((value, ctx) => {
    const pairs: Array<[string, number | undefined, number | undefined]> = [
      ["minDurationSec", value.minDurationSec, value.maxDurationSec],
      ["maxTotalDurationSec", value.minDurationSec, value.maxTotalDurationSec],
      ["minWidth", value.minWidth, value.maxWidth],
      ["minHeight", value.minHeight, value.maxHeight],
      ["minAspectRatio", value.minAspectRatio, value.maxAspectRatio],
      ["minTotalPixels", value.minTotalPixels, value.maxTotalPixels],
      ["minFps", value.minFps, value.maxFps],
    ];
    for (const [minKey, min, max] of pairs) {
      if (min !== undefined && max !== undefined && min > max) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [minKey],
          message: `${minKey} must not exceed its maximum`,
        });
      }
    }
  });

export type ReferenceVideoLimits = z.infer<typeof referenceVideoLimitsSchema>;

export interface ReferenceVideoMetadata {
  durationSec?: number | null;
  width?: number | null;
  height?: number | null;
  aspectRatio?: string | null;
  format?: ReferenceVideoFormat | string | null;
  mimeType?: string | null;
  size?: number | null;
}

export interface ReferenceVideoIssue {
  code: string;
  message: string;
  path: string;
}

const formatByMimeType: Record<string, ReferenceVideoFormat> = {
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/x-matroska": "mkv",
  "video/webm": "webm",
};

const mimeTypeByFormat: Record<ReferenceVideoFormat, string> = {
  mp4: "video/mp4",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
  webm: "video/webm",
};

export function referenceVideoFormatFromMimeType(
  mimeType?: string | null,
): ReferenceVideoFormat | null {
  if (!mimeType) return null;
  return formatByMimeType[mimeType.toLowerCase().trim()] ?? null;
}

export function referenceVideoMimeType(format: ReferenceVideoFormat): string {
  return mimeTypeByFormat[format];
}

/** Resolve limits only when the model has valid, verified configuration. */
export function resolveReferenceVideoLimits(
  capabilities?: { referenceVideosLimits?: ReferenceVideoLimits | null } | null,
): ReferenceVideoLimits | null {
  const parsed = referenceVideoLimitsSchema.safeParse(
    capabilities?.referenceVideosLimits,
  );
  return parsed.success ? parsed.data : null;
}

export function referenceVideoAccept(limits: ReferenceVideoLimits): string {
  return limits.allowedFormats
    .map((format) => referenceVideoMimeType(format))
    .join(",");
}

export function describeReferenceVideoLimits(
  limits: ReferenceVideoLimits,
): string {
  const parts = [limits.allowedFormats.map((f) => f.toUpperCase()).join(", ")];
  if (limits.minDurationSec !== undefined || limits.maxDurationSec !== undefined) {
    const min = limits.minDurationSec ?? 0;
    const max = limits.maxDurationSec;
    parts.push(max === undefined ? `${min}s or longer` : `${min}–${max}s`);
  } else if (limits.maxTotalDurationSec !== undefined) {
    parts.push(`up to ${limits.maxTotalDurationSec}s total`);
  }
  if (limits.minWidth !== undefined || limits.maxWidth !== undefined) {
    parts.push(
      `${limits.minWidth ?? 0}–${limits.maxWidth ?? "∞"} px wide`,
    );
  }
  if (limits.maxFileSizeBytes !== undefined) {
    parts.push(`max ${Math.round(limits.maxFileSizeBytes / 1_000_000)} MB`);
  }
  return parts.join(" · ");
}

function issue(
  code: string,
  path: string,
  message: string,
): ReferenceVideoIssue {
  return { code, path, message };
}

/**
 * Validate the metadata we can read without parsing video bytes. Returns an
 * empty array when limits are not configured or all known values are valid.
 */
export function validateReferenceVideoMetadata(
  limits: ReferenceVideoLimits | null,
  metadata: ReferenceVideoMetadata,
): ReferenceVideoIssue[] {
  if (!limits) return [];

  const issues: ReferenceVideoIssue[] = [];
  const duration = metadata.durationSec;
  if (typeof duration === "number" && Number.isFinite(duration)) {
    if (
      limits.minDurationSec !== undefined &&
      duration < limits.minDurationSec
    ) {
      issues.push(
        issue(
          "duration_too_short",
          "referenceVideoDurationSec",
          `Reference video must be at least ${limits.minDurationSec} seconds.`,
        ),
      );
    }
    if (
      limits.maxDurationSec !== undefined &&
      duration > limits.maxDurationSec
    ) {
      issues.push(
        issue(
          "duration_too_long",
          "referenceVideoDurationSec",
          `Reference video must be no longer than ${limits.maxDurationSec} seconds.`,
        ),
      );
    }
    if (
      limits.maxTotalDurationSec !== undefined &&
      duration > limits.maxTotalDurationSec
    ) {
      issues.push(
        issue(
          "total_duration_exceeded",
          "referenceVideoDurationSec",
          `Reference videos must not exceed ${limits.maxTotalDurationSec} seconds in total.`,
        ),
      );
    }
  }

  if (limits.maxVideos !== undefined && limits.maxVideos < 1) {
    issues.push(
      issue("too_many_videos", "previewAssetId", "This model accepts no reference videos."),
    );
  }

  const { width, height } = metadata;
  if (typeof width === "number" && Number.isFinite(width)) {
    if (limits.minWidth !== undefined && width < limits.minWidth) {
      issues.push(
        issue("width_too_small", "previewAssetId", `Reference video must be at least ${limits.minWidth} px wide.`),
      );
    }
    if (limits.maxWidth !== undefined && width > limits.maxWidth) {
      issues.push(
        issue("width_too_large", "previewAssetId", `Reference video must be at most ${limits.maxWidth} px wide.`),
      );
    }
  }
  if (typeof height === "number" && Number.isFinite(height)) {
    if (limits.minHeight !== undefined && height < limits.minHeight) {
      issues.push(
        issue("height_too_small", "previewAssetId", `Reference video must be at least ${limits.minHeight} px tall.`),
      );
    }
    if (limits.maxHeight !== undefined && height > limits.maxHeight) {
      issues.push(
        issue("height_too_large", "previewAssetId", `Reference video must be at most ${limits.maxHeight} px tall.`),
      );
    }
  }
  if (
    typeof width === "number" &&
    typeof height === "number" &&
    width > 0 &&
    height > 0
  ) {
    const ratio = width / height;
    if (limits.minAspectRatio !== undefined && ratio < limits.minAspectRatio) {
      issues.push(
        issue("aspect_ratio_too_small", "previewAssetId", `Reference video aspect ratio must be at least ${limits.minAspectRatio}.`),
      );
    }
    if (limits.maxAspectRatio !== undefined && ratio > limits.maxAspectRatio) {
      issues.push(
        issue("aspect_ratio_too_large", "previewAssetId", `Reference video aspect ratio must be at most ${limits.maxAspectRatio}.`),
      );
    }
    const pixels = width * height;
    if (
      limits.minTotalPixels !== undefined &&
      pixels < limits.minTotalPixels
    ) {
      issues.push(
        issue("pixels_too_few", "previewAssetId", "Reference video resolution is too low."),
      );
    }
    if (
      limits.maxTotalPixels !== undefined &&
      pixels > limits.maxTotalPixels
    ) {
      issues.push(
        issue("pixels_too_many", "previewAssetId", "Reference video resolution is too high."),
      );
    }
  }

  if (
    typeof metadata.size === "number" &&
    limits.maxFileSizeBytes !== undefined &&
    metadata.size > limits.maxFileSizeBytes
  ) {
    issues.push(
      issue(
        "file_too_large",
        "previewAssetId",
        `Reference video must be no larger than ${Math.round(limits.maxFileSizeBytes / 1_000_000)} MB.`,
      ),
    );
  }

  const format = metadata.format ?? referenceVideoFormatFromMimeType(metadata.mimeType);
  if (
    format &&
    !limits.allowedFormats.includes(format as ReferenceVideoFormat)
  ) {
    issues.push(
      issue(
        "unsupported_format",
        "previewAssetId",
        "This video format is not supported.",
      ),
    );
  }

  return issues;
}
