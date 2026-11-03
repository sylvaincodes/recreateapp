import { z } from "zod";

export const generateVideoRequestSchema = z.object({
  templateId: z.string().uuid("Invalid template ID format"),
  inputValues: z.record(z.string(), z.any()),
  idempotencyKey: z.string().min(1).max(255).optional(),
});

export type GenerateVideoRequestInput = z.infer<
  typeof generateVideoRequestSchema
>;

export const generationStatusSchema = z.enum([
  "QUEUED",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);

export type GenerationStatusInput = z.infer<typeof generationStatusSchema>;
