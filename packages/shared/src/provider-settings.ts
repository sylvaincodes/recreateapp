import { z } from "zod";
import type { ProviderKey } from "./video/providers/provider-key.js";

export const PROVIDER_UNAVAILABLE_MESSAGE =
  "This provider is temporarily unavailable. Please try again later.";

export const RESERVATION_STATES = ["RESERVED", "SETTLED", "RELEASED"] as const;
export const reservationStateSchema = z.enum(RESERVATION_STATES);
export type ReservationState = (typeof RESERVATION_STATES)[number];

export const providerConfigUpdateSchema = z
  .object({
    enabled: z.boolean(),
    dailySpendCapMicros: z
      .number()
      .int()
      .nonnegative()
      .max(Number.MAX_SAFE_INTEGER),
    disabledReason: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export type ProviderConfigUpdateInput = z.infer<
  typeof providerConfigUpdateSchema
>;

export interface ProviderConfigResponse {
  provider: ProviderKey;
  enabled: boolean;
  dailySpendCapMicros: number;
  disabledReason: string | null;
  disabledAt: string | Date | null;
  updatedBy: string | null;
  updatedAt: string | Date;
  spentTodayMicros: number;
}

export interface ModelPickerItem {
  id: string;
  provider: ProviderKey;
  providerLabel: string;
  modelId: string;
  displayName: string;
  mode: string;
  pricePerSecondMicros: number | null;
  estimatedCostMicros: number | null;
  audioSupported: boolean;
  maxDurationSec: number | null;
  resolutions: string[];
  status: "ENABLED";
}
