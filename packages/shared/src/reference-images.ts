import { z } from "zod";

export const referenceImageFormats = ["jpeg", "png", "webp", "gif"] as const;
export type ReferenceImageFormat = (typeof referenceImageFormats)[number];

export const referenceImageLimitsSchema = z
  .strictObject({
    minWidth: z.number().int().positive(),
    maxWidth: z.number().int().positive(),
    minHeight: z.number().int().positive(),
    maxHeight: z.number().int().positive(),
    minAspectRatio: z.number().positive(),
    maxAspectRatio: z.number().positive(),
    maxFileSizeBytes: z.number().int().positive(),
    allowedFormats: z.array(z.enum(referenceImageFormats)).min(1),
  })
  .superRefine((value, ctx) => {
    if (value.minWidth > value.maxWidth) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minWidth"],
        message: "minWidth must not exceed maxWidth",
      });
    }
    if (value.minHeight > value.maxHeight) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minHeight"],
        message: "minHeight must not exceed maxHeight",
      });
    }
    if (value.minAspectRatio > value.maxAspectRatio) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minAspectRatio"],
        message: "minAspectRatio must not exceed maxAspectRatio",
      });
    }
  });

export type ReferenceImageLimits = z.infer<typeof referenceImageLimitsSchema>;

export const DEFAULT_REFERENCE_IMAGE_LIMITS: ReferenceImageLimits = {
  minWidth: 300,
  maxWidth: 6000,
  minHeight: 300,
  maxHeight: 6000,
  minAspectRatio: 0.4,
  maxAspectRatio: 2.5,
  maxFileSizeBytes: 30_000_000,
  allowedFormats: ["jpeg", "png", "webp", "gif"],
};

export interface ReferenceImageMetadata {
  width?: number | null;
  height?: number | null;
  format?: string | null;
  mimeType?: string | null;
  size?: number | null;
}

export interface ReferenceImageIssue {
  code: string;
  message: string;
  path: string;
}

const formatByMimeType: Record<string, ReferenceImageFormat> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const mimeTypeByFormat: Record<ReferenceImageFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export function referenceImageFormatFromMimeType(
  mimeType?: string | null,
): ReferenceImageFormat | null {
  if (!mimeType) return null;
  return formatByMimeType[mimeType.toLowerCase()] ?? null;
}

export function referenceImageMimeType(format: ReferenceImageFormat): string {
  return mimeTypeByFormat[format];
}

export function resolveReferenceImageLimits(
  capabilities?: { referenceImageLimits?: ReferenceImageLimits | null } | null,
): ReferenceImageLimits {
  const parsed = referenceImageLimitsSchema.safeParse(
    capabilities?.referenceImageLimits,
  );
  return parsed.success ? parsed.data : DEFAULT_REFERENCE_IMAGE_LIMITS;
}

export function referenceImageAccept(limits: ReferenceImageLimits): string {
  return limits.allowedFormats
    .map((format) => referenceImageMimeType(format))
    .join(",");
}

export function describeReferenceImageLimits(
  limits: ReferenceImageLimits,
): string {
  const formats = limits.allowedFormats
    .map((format) => format.toUpperCase())
    .join(", ");
  const maxMb = Math.round(limits.maxFileSizeBytes / 1_000_000);
  return [
    formats,
    `${limits.minWidth}–${limits.maxWidth} × ${limits.minHeight}–${limits.maxHeight} px`,
    `aspect ${limits.minAspectRatio}–${limits.maxAspectRatio}`,
    `max ${maxMb} MB`,
  ].join(" · ");
}

export function validateReferenceImageMetadata(
  metadata: ReferenceImageMetadata,
  limits: ReferenceImageLimits = DEFAULT_REFERENCE_IMAGE_LIMITS,
  path = "file",
): ReferenceImageIssue[] {
  const issues: ReferenceImageIssue[] = [];
  const format =
    metadata.format ?? referenceImageFormatFromMimeType(metadata.mimeType);
  const mimeFormat = referenceImageFormatFromMimeType(metadata.mimeType);

  if (!format || !referenceImageFormats.includes(format as ReferenceImageFormat)) {
    issues.push({
      code: "unsupported_format",
      message: "Reference image must be a JPEG, PNG, WebP, or GIF file.",
      path,
    });
    return issues;
  }

  if (mimeFormat && mimeFormat !== format) {
    issues.push({
      code: "format_mismatch",
      message: "Reference image file type does not match its contents.",
      path,
    });
  }

  if (!limits.allowedFormats.includes(format as ReferenceImageFormat)) {
    issues.push({
      code: "format_not_allowed",
      message: "This model does not accept that reference image format.",
      path,
    });
  }

  const width = metadata.width;
  const height = metadata.height;
  if (
    !Number.isFinite(width ?? Number.NaN) ||
    !Number.isFinite(height ?? Number.NaN) ||
    (width ?? 0) <= 0 ||
    (height ?? 0) <= 0
  ) {
    issues.push({
      code: "metadata_unavailable",
      message: "Reference image could not be read. Re-upload the image.",
      path,
    });
    return issues;
  }

  const numericWidth = width as number;
  const numericHeight = height as number;

  if (numericWidth < limits.minWidth || numericWidth > limits.maxWidth) {
    issues.push({
      code: "invalid_width",
      message: `Reference image width must be between ${limits.minWidth} and ${limits.maxWidth} px.`,
      path,
    });
  }
  if (numericHeight < limits.minHeight || numericHeight > limits.maxHeight) {
    issues.push({
      code: "invalid_height",
      message: `Reference image height must be between ${limits.minHeight} and ${limits.maxHeight} px.`,
      path,
    });
  }

  const aspectRatio = numericWidth / numericHeight;
  if (
    aspectRatio < limits.minAspectRatio ||
    aspectRatio > limits.maxAspectRatio
  ) {
    issues.push({
      code: "invalid_aspect_ratio",
      message: `Reference image aspect ratio must be between ${limits.minAspectRatio} and ${limits.maxAspectRatio}.`,
      path,
    });
  }

  if (
    metadata.size !== undefined &&
    metadata.size !== null &&
    metadata.size > limits.maxFileSizeBytes
  ) {
    issues.push({
      code: "file_too_large",
      message: `Reference image must be smaller than ${Math.round(
        limits.maxFileSizeBytes / 1_000_000,
      )} MB.`,
      path,
    });
  }

  return issues;
}
