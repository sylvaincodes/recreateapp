import { BadRequestException } from "@nestjs/common";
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
  "SUBMITTING",
  "AMBIGUOUS_SUBMISSION",
  "PROCESSING",
  "FINALIZING",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
]);

export type GenerationStatusInput = z.infer<typeof generationStatusSchema>;

const generationStatusFilters: Record<string, GenerationStatusInput[]> = {
  ACTIVE: [
    "QUEUED",
    "SUBMITTING",
    "AMBIGUOUS_SUBMISSION",
    "PROCESSING",
    "FINALIZING",
  ],
  FAILED: ["FAILED", "CANCELLED"],
};

generationStatusFilters.PROCESSING = generationStatusFilters.ACTIVE;

export function parseGenerationStatuses(
  value?: string,
): GenerationStatusInput[] | undefined {
  if (!value || value === "ALL") {
    return undefined;
  }

  const statuses = value
    .split(",")
    .map((status) => status.trim())
    .filter(Boolean)
    .flatMap((status) => generationStatusFilters[status] ?? [status]);

  const invalid = statuses.find(
    (status) => !generationStatusSchema.safeParse(status).success,
  );
  if (invalid) {
    throw new BadRequestException(`Invalid generation status "${invalid}"`);
  }

  return statuses as GenerationStatusInput[];
}

