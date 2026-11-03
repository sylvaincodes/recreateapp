import { z } from "zod";

export const uploadKindSchema = z.enum([
  "source_video",
  "preview_video",
  "poster",
  "output",
]);

const allowedContentTypes = [
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export const presignUploadSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.enum(allowedContentTypes),
  kind: uploadKindSchema,
  size: z
    .number()
    .int()
    .positive()
    .max(250 * 1024 * 1024)
    .optional(),
});

export const completeUploadSchema = z.object({
  key: z.string().trim().min(1).max(1024),
});

export type PresignUploadDto = z.infer<typeof presignUploadSchema>;
export type CompleteUploadDto = z.infer<typeof completeUploadSchema>;
