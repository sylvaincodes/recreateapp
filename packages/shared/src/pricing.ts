import type { ModelPrice } from './index.js';

export const MICROS_PER_CREDIT = 1_000_000;

/**
 * Calculate the integer credit cost for a generation.
 *
 * Formula:
 *   baseCost = ceil(pricePerMicros * durationSeconds / MICROS_PER_CREDIT)
 *   totalCost = baseCost + creditCostOverride
 *
 * @param pricePerMicros - price per microsecond from ModelPrice (micro-credits)
 * @param durationSeconds - video duration in seconds
 * @param creditCostOverride - optional fixed override from TemplateVersion
 * @returns total credit cost as an integer (minimum 0)
 */
export function calculateCreditCost({
  pricePerMicros,
  durationSeconds,
  creditCostOverride = 0,
}: {
  pricePerMicros: number;
  durationSeconds: number;
  creditCostOverride?: number;
}): number {
  const baseCost = Math.ceil((pricePerMicros * durationSeconds) / MICROS_PER_CREDIT);
  const total = baseCost + Math.max(0, creditCostOverride);
  return Math.max(0, total);
}

/**
 * Select the latest applicable ModelPrice for a model at a given point in time.
 * Prices are append-only; the latest effectiveFrom <= now wins.
 * If resolution/audio are provided, match those too.
 */
export function selectModelPrice({
  prices,
  now,
  resolution,
  audio,
}: {
  prices: ModelPrice[];
  now: Date | string;
  resolution?: string;
  audio?: boolean;
}): ModelPrice | null {
  const nowTs = typeof now === 'string' ? new Date(now).getTime() : now.getTime();

  const applicable = prices.filter((price) => {
    const effectiveTs = new Date(price.effectiveFrom).getTime();
    if (effectiveTs > nowTs) return false;
    if (resolution !== undefined && price.resolution !== resolution) return false;
    if (audio !== undefined && price.audio !== audio) return false;
    return true;
  });

  if (applicable.length === 0) return null;

  return applicable.sort(
    (a, b) =>
      new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime(),
  )[0];
}
