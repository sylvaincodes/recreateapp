import type { AccessLevel, ModelPrice } from './index.js';

export const MICROS_PER_CREDIT = 1_000_000;

/**
 * Resolve the credit cost for a single generation.
 *
 * Resolution order:
 *   1. explicit `creditCostOverride` wins (admin override)
 *   2. applicable `ModelPrice` (latest effectiveFrom <= now, matching resolution/audio)
 *   3. `accessLevel === "FREE"` => 0 credits
 *   4. otherwise => `source: "missing_price"` (do NOT silently make PAID models free)
 *
 * Returns a `CreditCostResult`; callers map `missing_price` to a 400 error.
 */
export interface CreditCostResult {
  credits: number;
  source: "override" | "model_price" | "free" | "missing_price";
  pricePerMicros?: number;
}

export function resolveCreditCost({
  accessLevel,
  prices,
  now,
  resolution,
  audio,
  durationSeconds,
  creditCostOverride,
}: {
  accessLevel?: AccessLevel | null;
  prices: ModelPrice[];
  now?: Date | string;
  resolution?: string;
  audio?: boolean;
  durationSeconds: number;
  creditCostOverride?: number | null;
}): CreditCostResult {
  if (creditCostOverride !== null && creditCostOverride !== undefined) {
    return { credits: Math.max(0, creditCostOverride), source: "override" };
  }

  const nowTs =
    now === undefined ? Date.now() : typeof now === "string" ? new Date(now).getTime() : now.getTime();

  const applicable = prices.filter((price) => {
    const effectiveTs = new Date(price.effectiveFrom).getTime();
    if (effectiveTs > nowTs) return false;
    if (resolution !== undefined && price.resolution !== resolution) return false;
    if (audio !== undefined && price.audio !== audio) return false;
    return true;
  });

  if (applicable.length > 0) {
    const price = applicable.sort(
      (a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime(),
    )[0];
    const credits = Math.max(
      0,
      Math.ceil((price.pricePerMicros * durationSeconds) / MICROS_PER_CREDIT),
    );
    return { credits, source: "model_price", pricePerMicros: price.pricePerMicros };
  }

  if (accessLevel === "FREE") {
    return { credits: 0, source: "free" };
  }

  return { credits: 0, source: "missing_price" };
}

/**
 * Calculate the integer credit cost for a generation (legacy helper).
 *
 * Formula:
 *   baseCost = ceil(pricePerMicros * durationSeconds / MICROS_PER_CREDIT)
 *   totalCost = baseCost + creditCostOverride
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
  const nowTs = typeof now === "string" ? new Date(now).getTime() : now.getTime();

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
