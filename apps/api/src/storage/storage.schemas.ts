import { z } from "zod";
import {
  referenceImageFormats,
  type ReferenceImageFormat,
} from "@repo/shared";

export const uploadKindSchema = z.enum([
  "source_video",
  "preview_video",
  "reference_image",
  "poster",
  "output",
]);

const imageContentTypeByFormat: Record<ReferenceImageFormat, string> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export const referenceImageContentTypes = referenceImageFormats.map(
  (format) => imageContentTypeByFormat[format],
);

export const allowedContentTypes = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  ...referenceImageContentTypes,
] as const;

export const presignUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.enum(allowedContentTypes),
  kind: uploadKindSchema,
  modelId: z.string().trim().min(1).max(255).optional(),
  size: z
    .number()
    .int()
    .positive()
    .max(250 * 1024 * 1024)
    .optional(),
});

export const referenceImagePresignSchema = presignUploadSchema.extend({
  contentType: z.enum(
    referenceImageContentTypes as unknown as [
      string,
      ...string[],
    ],
  ),
  kind: z.literal("reference_image"),
});

export const completeUploadSchema = z.object({
  key: z.string().trim().min(1).max(1024),
});

export type PresignUploadDto = z.infer<typeof presignUploadSchema>;
export type ReferenceImagePresignDto = z.infer<
  typeof referenceImagePresignSchema
>;
export type CompleteUploadDto = z.infer<typeof completeUploadSchema>;
