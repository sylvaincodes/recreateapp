import { z } from 'zod';

// 1. Define allowed input types for your video templates
export const inputTypeEnum = z.enum(['IMAGE', 'TEXT', 'SELECT', 'NUMBER', 'TOGGLE']);
export type InputType = z.infer<typeof inputTypeEnum>;

// 2. Schema for a single template input defined by the admin
export const templateInputSchema = z.object({
  key: z.string().min(1, "Key identifier is required (e.g., 'character_1')"),
  type: inputTypeEnum,
  label: z.string().min(1, "Display label is required"),
  helpText: z.string().optional(),
  required: z.boolean().default(true),
  sortOrder: z.number().default(0),
  config: z.record(z.any()).optional(), // For dropdown choices, max lengths, etc.
  mapsTo: z.object({
    kind: z.enum(['prompt_text', 'reference_image', 'start_frame']),
    slot: z.number().optional(),
    promptHint: z.string().optional(),
  }).optional(),
});

export type TemplateInputDto = z.infer<typeof templateInputSchema>;

// 3. Schema for validating user-submitted generation inputs against a template
export const generateVideoRequestSchema = z.object({
  templateId: z.string().uuid("Invalid template ID format"),
  inputValues: z.record(z.string(), z.any()), // Dynamic key-value pairs provided by the user
});

export type GenerateVideoRequestDto = z.infer<typeof generateVideoRequestSchema>;
