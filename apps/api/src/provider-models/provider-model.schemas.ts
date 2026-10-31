import { z } from "zod";

export const providerModelModeSchema = z.enum([
  "TEXT_TO_VIDEO",
  "IMAGE_TO_VIDEO",
  "VIDEO_TO_VIDEO",
  "REFERENCE_TO_VIDEO",
]);

export const providerModelStatusSchema = z.enum(["ACTIVE", "INACTIVE"]);

const optionalUrl = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) => value === "" || value.startsWith("http://") || value.startsWith("https://"),
    "Must be an http(s) URL",
  );

const providerModelFields = z.object({
  providerKey: z.string().trim().min(1).max(50).optional(),
  displayName: z.string().trim().min(1).max(200).optional(),
  modelId: z.string().trim().min(1).max(300).optional(),
  mode: providerModelModeSchema.optional(),
  status: providerModelStatusSchema.optional(),
  promptField: z.string().trim().min(1).max(100).optional(),
  sourceVideoField: z.string().trim().max(100).nullable().optional(),
  sourceVideoIsArray: z.boolean().optional(),
  negativePromptField: z.string().trim().max(100).nullable().optional(),
  aspectRatioField: z.string().trim().max(100).nullable().optional(),
  durationField: z.string().trim().max(100).nullable().optional(),
  durationValueType: z.string().trim().min(1).max(50).optional(),
  resolutionField: z.string().trim().max(100).nullable().optional(),
  aspectRatios: z.array(z.string().trim().min(1).max(30)).max(30).optional(),
  durations: z.array(z.union([z.string().max(30), z.number()])).max(50).optional(),
  resolutions: z.array(z.string().trim().min(1).max(30)).max(30).optional(),
  extraParams: z.record(z.any()).nullable().optional(),
  docsUrl: optionalUrl.nullable().optional(),
  notes: z.string().trim().max(4000).nullable().optional(),
});

export const createProviderModelSchema = providerModelFields.extend({
  displayName: z.string().trim().min(1).max(200),
  modelId: z.string().trim().min(1).max(300),
});

export const updateProviderModelSchema = providerModelFields;

export type CreateProviderModelDto = z.infer<typeof createProviderModelSchema>;
export type UpdateProviderModelDto = z.infer<typeof updateProviderModelSchema>;
