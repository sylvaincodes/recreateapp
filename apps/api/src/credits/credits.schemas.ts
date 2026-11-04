import { z } from "zod";

export const creditAdjustSchema = z.object({
  userId: z.string().uuid("Invalid user ID format"),
  amount: z.number().int("Amount must be an integer"),
  reason: z.string().min(1, "Reason is required"),
});

export type CreditAdjustInput = z.infer<typeof creditAdjustSchema>;
