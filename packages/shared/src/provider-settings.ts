import { z } from "zod";
import type { ProviderKey } from "./video/providers/provider-key.js";

export const PROVIDER_UNAVAILABLE_MESSAGE =
  "This provider is temporarily unavailable. Please try again later.";

/** Fallback daily spend cap used when an enabled provider has no positive cap. */
export const DEFAULT_PROVIDER_DAILY_CAP_MICROS = 100_000_000;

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

export interface PickerModelInput {
  id: string;
  providerKey: ProviderKey;
  modelId: string;
  displayName: string;
  isActive: boolean;
  capabilities?: {
    mode?: string;
    resolutions?: string[] | null;
    durations?: Array<string | number> | null;
    maxDurationSec?: number;
  } | null;
}

export interface PickerPriceInput {
  modelId: string;
  pricingType?: string | null;
  pricePerUnitMicros: number;
  audio?: boolean | null;
  resolution?: string | null;
  effectiveTo?: string | Date | null;
}

export interface ProviderCatalogResponse {
  enabledProviders: ProviderKey[];
  prices: PickerPriceInput[];
}

export function providerLabel(provider: ProviderKey): string {
  return provider === "FAL" ? "Fal" : "Kie";
}

/**
 * Build the model-picker catalogue. Disabled providers and inactive models are
 * removed before a model can be selected; the caller never sees a fallback.
 */
export function buildModelPickerItems({
  models,
  prices,
  enabledProviders,
  durationSeconds = 10,
  modeFilter = "ALL",
}: {
  models: PickerModelInput[];
  prices: PickerPriceInput[];
  enabledProviders: readonly ProviderKey[];
  durationSeconds?: number;
  modeFilter?: string;
}): ModelPickerItem[] {
  const enabled = new Set(enabledProviders);
  const now = Date.now();
  const activePrices = prices.filter((price) => {
    if (!price.effectiveTo) return true;
    return new Date(price.effectiveTo).getTime() > now;
  });

  return models
    .filter((model) => model.isActive && enabled.has(model.providerKey))
    .filter(
      (model) =>
        modeFilter === "ALL" || model.capabilities?.mode === modeFilter,
    )
    .map((model) => {
      const modelPrices = activePrices.filter(
        (price) => price.modelId === model.id,
      );
      const perSecond = modelPrices.find(
        (price) => price.pricingType === "PER_SECOND",
      );
      const durations = (model.capabilities?.durations ?? []).filter(
        (value): value is number =>
          typeof value === "number" && Number.isFinite(value),
      );
      const maxDuration =
        model.capabilities?.maxDurationSec ??
        (durations.length > 0 ? Math.max(...durations) : null);

      return {
        id: model.id,
        provider: model.providerKey,
        providerLabel: providerLabel(model.providerKey),
        modelId: model.modelId,
        displayName: model.displayName,
        mode: model.capabilities?.mode ?? "TEXT_TO_VIDEO",
        pricePerSecondMicros: perSecond?.pricePerUnitMicros ?? null,
        estimatedCostMicros: perSecond
          ? perSecond.pricePerUnitMicros * Math.max(1, Math.round(durationSeconds))
          : (modelPrices[0]?.pricePerUnitMicros ?? null),
        audioSupported: modelPrices.some((price) => price.audio === true),
        maxDurationSec: maxDuration,
        resolutions: model.capabilities?.resolutions ?? [],
        status: "ENABLED" as const,
      };
    });
}

export function groupModelPickerItems(
  items: ModelPickerItem[],
): Array<{ provider: ProviderKey; label: string; models: ModelPickerItem[] }> {
  const grouped = new Map<ProviderKey, ModelPickerItem[]>();
  for (const item of items) {
    const group = grouped.get(item.provider) ?? [];
    group.push(item);
    grouped.set(item.provider, group);
  }
  return [...grouped.entries()].map(([provider, models]) => ({
    provider,
    label: providerLabel(provider),
    models,
  }));
}
