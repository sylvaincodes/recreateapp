import { z } from "zod";

export const templateModeSchema = z.enum([
  "TEXT_TO_VIDEO",
  "IMAGE_TO_VIDEO",
  "VIDEO_TO_VIDEO",
  "REFERENCE_TO_VIDEO",
]);

const templateInputTypeSchema = z
  .enum([
    "text",
    "image",
    "select",
    "number",
    "toggle",
    "audio",
    "TEXT",
    "IMAGE",
    "SELECT",
    "NUMBER",
    "TOGGLE",
    "AUDIO",
  ])
  .transform((value) => value.toUpperCase());

const mapsToSchema = z
  .object({
    kind: z
      .enum([
        "prompt_text",
        "reference_image",
        "start_frame",
        "parameter",
        "conditional_prompt_fragment",
      ])
      .optional(),
    slot: z.number().int().nonnegative().optional(),
    prompt_hint: z.string().max(1000).optional(),
    promptHint: z.string().max(1000).optional(),
    parameter_key: z.string().max(100).optional(),
    parameterKey: z.string().max(100).optional(),
    fragment: z.string().max(2000).optional(),
  })
  .passthrough();

const templateInputPayloadSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(
      /^[A-Za-z_][A-Za-z0-9_]*$/,
      "Input keys must start with a letter or underscore and contain only letters, numbers, and underscores",
    ),
  type: templateInputTypeSchema,
  label: z.string().trim().min(1).max(200),
  helpText: z.string().max(1000).optional(),
  help_text: z.string().max(1000).optional(),
  required: z.boolean().optional(),
  sortOrder: z.number().int().nonnegative().optional(),
  sort_order: z.number().int().nonnegative().optional(),
  config: z.record(z.any()).optional(),
  configJson: z.record(z.any()).optional(),
  mapsTo: mapsToSchema.optional(),
  maps_to: mapsToSchema.optional(),
});

export const createTemplateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain lowercase letters, numbers, and single hyphens",
    )
    .optional(),
  description: z.string().max(2000).optional(),
  category: z.string().trim().max(100).optional(),
  categoryId: z.string().max(100).optional(),
  providerKey: z.string().trim().min(1).max(50).optional(),
  modelId: z.string().trim().min(1).max(300),
  mode: templateModeSchema.optional(),
  aspectRatio: z.string().trim().min(1).max(30).optional(),
  durationSeconds: z.number().int().nonnegative().max(3600).optional(),
  creditCost: z.number().int().nonnegative().max(1_000_000).optional(),
  promptTemplate: z.string().min(1).max(20_000),
  negativePrompt: z.string().max(20_000).optional(),
  sourceVideoUrl: z.string().max(2048).optional(),
  previewVideoUrl: z.string().max(2048).optional(),
  posterUrl: z.string().max(2048).optional(),
  publishImmediately: z.boolean().optional(),
  inputs: z.array(templateInputPayloadSchema).max(100).optional(),
  settingsJson: z.record(z.any()).optional(),
  providerBindingsJson: z.record(z.any()).optional(),
});

export type CreateTemplateDto = z.infer<typeof createTemplateSchema>;
export type TemplateInputPayload = z.infer<typeof templateInputPayloadSchema>;
