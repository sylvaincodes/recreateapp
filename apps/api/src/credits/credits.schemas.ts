import { z } from "zod";

export const creditAdjustSchema = z.object({
  userId: z.string().uuid("Invalid user ID format"),
  amount: z.number().int("Amount must be an integer"),
  reason: z.string().min(1, "Reason is required"),
});

export const creditPurchaseSchema = z.object({
  amount: z.number().int().positive("Amount must be positive"),
});

export type CreditAdjustInput = z.infer<typeof creditAdjustSchema>;
export type CreditPurchaseInput = z.infer<typeof creditPurchaseSchema>;
