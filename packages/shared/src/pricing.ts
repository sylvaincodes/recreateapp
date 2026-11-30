import {
  billableSecondsForBasis,
  billingBasisRequiresInput,
  parsePricingRules,
} from "./pricing-rules.js";
import type {
  AccessLevel,
  ModelPricingType,
  ModelBillingBasis,
  ModelPrice,
  PlatformPricingSettings,
  ModelMarkupOverride,
  PricingSnapshot,
} from "./index.js";

export const MICROS_PER_CREDIT = 1_000_000;
export const MICROS_PER_USD = 1_000_000;
export const DEFAULT_CREDITS_PER_USD = 100;
export const DEFAULT_MARKUP_PERCENT = 30;

export interface ProviderCostResult {
  /** Estimated provider cost in micro-USD. */
  costMicros: number;
  pricingType: ModelPricingType;
  billingBasis: ModelBillingBasis;
  pricePerUnitMicros: number;
  /** Billable units (seconds for PER_SECOND, 1 for PER_VIDEO, megapixels for PER_MEGAPIXEL, etc.) */
  billableUnits: number;
  billableInputSeconds: number;
  billableOutputSeconds: number;
  matchedPriceId: string | null;
  matchedPriceVariantKey: string | null;
  matchedPricingRuleId: string | null;
  appliedRateMicros: number | null;
  source: "model_price" | "missing_price";
}

/**
 * Credit cost result — kept for backward compatibility.
 * `credits` is the internal credit amount to charge the user.
 */
export interface CreditCostResult {
  credits: number;
  source: "override" | "model_price" | "free" | "missing_price";
  pricePerUnitMicros?: number;
  providerCostMicros?: number;
  customerPriceMicros?: number;
  markupPercent?: number;
  creditsPerUsd?: number;
  matchedPriceId?: string | null;
  pricingSettingsVersionId?: string | null;
  markupSource?: "global" | "model-specific" | null;
  advancedOverrideApplied?: boolean;
  overrideReason?: string | null;
}

/**
 * Parse a resolution string like "1920x1080" into megapixels.
 * Returns null if the format is unrecognized.
 */
export function resolveMegapixels(resolution?: string | null): number | null {
  if (!resolution) return null;
  const match = resolution.trim().match(/^(\d+)\s*[xX]\s*(\d+)$/);
  if (!match) return null;
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (!width || !height) return null;
  return (width * height) / 1_000_000;
}

/**
 * Resolve the provider cost in micro-USD from a model's pricing records.
 *
 * Resolution order:
 *   1. Find applicable ModelPrice record (effectiveFrom <= now, effectiveTo > now or null,
 *      matching resolution and audio when those dimensions apply).
 *   2. Use a matching `pricingConfig.rules[]` entry when present. Rules describe
 *      whether input seconds, output seconds, both, or a fixed price are billed.
 *   3. Otherwise use the legacy top-level columns:
 *      costMicros = pricePerUnitMicros × billableUnits × billingMultiplier.
 *      billingMultiplier is 1 for OUTPUT/INPUT, 2 for INPUT_AND_OUTPUT.
 *   4. If no matching record, return source: "missing_price".
 *
 * Never silently falls back to another resolution/audio variant.
 */
export function resolveProviderCost({
  prices,
  now,
  resolution,
  audio,
  durationSeconds,
  tokenCount,
  hasReferenceVideo,
  referenceVideoSeconds,
}: {
  prices: ModelPrice[];
  now?: Date | string;
  resolution?: string | null;
  audio?: boolean | null;
  durationSeconds: number;
  tokenCount?: number;
  hasReferenceVideo?: boolean;
  referenceVideoSeconds?: number | null;
}): ProviderCostResult {
  const nowTs =
    now === undefined
      ? Date.now()
      : typeof now === "string"
        ? new Date(now).getTime()
        : now.getTime();

  const megapixels = resolution ? resolveMegapixels(resolution) : null;

  const missingPrice = (): ProviderCostResult => ({
    costMicros: 0,
    pricingType: "PER_SECOND",
    billingBasis: "OUTPUT",
    pricePerUnitMicros: 0,
    billableUnits: 0,
    billableInputSeconds: 0,
    billableOutputSeconds: 0,
    matchedPriceId: null,
    matchedPriceVariantKey: null,
    matchedPricingRuleId: null,
    appliedRateMicros: null,
    source: "missing_price",
  });

  const applicable = prices.filter((price) => {
    const effectiveTs = new Date(price.effectiveFrom).getTime();
    if (effectiveTs > nowTs) return false;
    if (price.effectiveTo) {
      const effectiveToTs = new Date(price.effectiveTo).getTime();
      if (effectiveToTs <= nowTs) return false;
    }
    if (resolution !== undefined && resolution !== null) {
      if (price.resolution === undefined || price.resolution === null) {
        // Price record has no resolution constraint — matches any resolution
      } else if (price.resolution !== resolution) {
        return false;
      }
    }
    if (audio !== undefined && audio !== null) {
      if (price.audio === undefined || price.audio === null) {
        // Price record has no audio constraint — matches any audio
      } else if (price.audio !== audio) {
        return false;
      }
    }
    return true;
  });

  if (applicable.length === 0) {
    return missingPrice();
  }

  // Latest effectiveFrom wins
  const price = applicable.sort(
    (a, b) =>
      new Date(b.effectiveFrom).getTime() -
      new Date(a.effectiveFrom).getTime(),
  )[0];

  const pricingType = price.pricingType;
  const unitCost = price.pricePerUnitMicros;
  const outputSeconds = Number.isFinite(durationSeconds)
    ? Math.max(0, durationSeconds)
    : 0;
  const inputSeconds = Number.isFinite(referenceVideoSeconds ?? undefined)
    ? Math.max(0, referenceVideoSeconds ?? 0)
    : 0;
  const hasVideo = Boolean(hasReferenceVideo);

  const rule = parsePricingRules(price.pricingConfig).find(
    (candidate) => candidate.when.hasReferenceVideo === hasVideo,
  );

  if (rule) {
    const billingBasis = rule.billingBasis ?? price.billingBasis;
    const billable = billableSecondsForBasis(
      billingBasis,
      inputSeconds,
      outputSeconds,
    );
    const requiresInput =
      pricingType === "PER_SECOND" &&
      rule.mode !== "fixed" &&
      billingBasisRequiresInput(billingBasis);
    if (requiresInput && inputSeconds <= 0) {
      return missingPrice();
    }

    let billableUnits = billable.billableUnits;
    let billableInputSeconds = billable.billableInputSeconds;
    let billableOutputSeconds = billable.billableOutputSeconds;
    let costMicros = 0;
    let appliedRateMicros: number | null = null;
    let effectiveUnitCost = unitCost;

    switch (rule.mode) {
      case "separate": {
        appliedRateMicros = null;
        const inputRateMicros = rule.inputRateMicros ?? unitCost;
        const outputRateMicros = rule.outputRateMicros ?? unitCost;
        effectiveUnitCost =
          rule.outputRateMicros ?? rule.inputRateMicros ?? unitCost;
        costMicros = Math.ceil(
          inputRateMicros * billableInputSeconds +
            outputRateMicros * billableOutputSeconds,
        );
        break;
      }
      case "fixed": {
        billableUnits = 1;
        billableInputSeconds = 0;
        billableOutputSeconds = 0;
        appliedRateMicros = rule.fixedMicros ?? rule.rateMicros ?? null;
        effectiveUnitCost = appliedRateMicros ?? unitCost;
        costMicros = Math.max(0, Math.ceil(effectiveUnitCost));
        break;
      }
      case "per_second":
      default: {
        appliedRateMicros = rule.rateMicros ?? null;
        effectiveUnitCost = rule.rateMicros ?? unitCost;
        costMicros = Math.ceil(effectiveUnitCost * billableUnits);
        break;
      }
    }

    return {
      costMicros: Math.max(0, costMicros),
      pricingType,
      billingBasis,
      pricePerUnitMicros: effectiveUnitCost,
      billableUnits,
      billableInputSeconds,
      billableOutputSeconds,
      matchedPriceId: price.id,
      matchedPriceVariantKey: price.variantKey,
      matchedPricingRuleId: rule.id ?? null,
      appliedRateMicros,
      source: "model_price",
    };
  }

  const billingBasis = price.billingBasis;
  const legacyBillable = billableSecondsForBasis(
    billingBasis,
    inputSeconds,
    outputSeconds,
  );
  if (
    pricingType === "PER_SECOND" &&
    billingBasisRequiresInput(billingBasis) &&
    inputSeconds <= 0
  ) {
    return missingPrice();
  }

  // Determine billable units based on pricing type
  let billableUnits = 0;
  switch (pricingType) {
    case "PER_SECOND":
      billableUnits = legacyBillable.billableUnits;
      break;
    case "PER_VIDEO":
      billableUnits = 1;
      break;
    case "PER_MEGAPIXEL":
      billableUnits = megapixels ?? 0;
      break;
    case "PER_1K_TOKENS":
      billableUnits = tokenCount ? tokenCount / 1000 : 0;
      break;
    case "CUSTOM":
      billableUnits = 1; // Custom pricing handled via pricingConfig; default to 1 unit
      break;
  }

  const costMicros = Math.max(0, Math.ceil(unitCost * billableUnits));

  return {
    costMicros,
    pricingType,
    billingBasis,
    pricePerUnitMicros: unitCost,
    billableUnits,
    billableInputSeconds:
      pricingType === "PER_SECOND" ? legacyBillable.billableInputSeconds : 0,
    billableOutputSeconds:
      pricingType === "PER_SECOND" ? legacyBillable.billableOutputSeconds : 0,
    matchedPriceId: price.id,
    matchedPriceVariantKey: price.variantKey,
    matchedPricingRuleId: null,
    appliedRateMicros: null,
    source: "model_price",
  };
}

/**
 * Apply platform markup to provider cost using precise integer arithmetic.
 *
 * Formula:
 *   CustomerPriceMicros = ceil(ProviderCostMicros × (100 + MarkupPercent) / 100)
 *
 * No floating-point arithmetic is used.
 */
export function resolveCustomerPrice({
  providerCostMicros,
  markupPercent,
}: {
  providerCostMicros: number;
  markupPercent: number;
}): { customerPriceMicros: number } {
  // ceil(providerCostMicros × (100 + markupPercent) / 100)
  // Using BigInt for precise integer arithmetic
  const numerator = BigInt(providerCostMicros) * BigInt(100 + markupPercent);
  const customerPriceMicros = Number(
    (numerator + BigInt(99)) / BigInt(100),
  );
  return { customerPriceMicros };
}

/**
 * Convert customer price in micro-USD to internal credits.
 *
 * Formula:
 *   Credits = ceil(CustomerPriceMicros × CreditsPerUsd / 1,000,000)
 *
 * No floating-point arithmetic is used.
 */
export function resolveCredits({
  customerPriceMicros,
  creditsPerUsd,
}: {
  customerPriceMicros: number;
  creditsPerUsd: number;
}): number {
  // ceil(customerPriceMicros × creditsPerUsd / 1,000,000)
  const numerator = BigInt(customerPriceMicros) * BigInt(creditsPerUsd);
  return Number((numerator + BigInt(999_999)) / BigInt(1_000_000));
}

/**
 * Select the applicable markup percentage for a model.
 *
 * Priority:
 *   1. Model-specific markup override (if configured and effective)
 *   2. Platform default markup percent
 */
export function resolveMarkupPercent({
  modelMarkupOverride,
  defaultMarkupPercent,
}: {
  modelMarkupOverride: ModelMarkupOverride | null;
  defaultMarkupPercent: number;
}): { markupPercent: number; source: "global" | "model-specific" } {
  if (modelMarkupOverride) {
    return { markupPercent: modelMarkupOverride.markupPercent, source: "model-specific" };
  }
  return { markupPercent: defaultMarkupPercent, source: "global" };
}

/**
 * Resolve the credit cost for a single generation using platform pricing settings.
 *
 * Resolution order:
 *   1. explicit `creditCostOverride` wins (admin override, in credits)
 *   2. applicable `ModelPrice` → provider cost in micro-USD → apply markup → customer price → convert to credits
 *   3. `accessLevel === "FREE"` => 0 credits charged (but provider cost still calculated)
 *   4. otherwise => `source: "missing_price"` (do NOT silently make PAID models free)
 *
 * Returns a `CreditCostResult`; callers map `missing_price` to a 400 error.
 */
export function resolveCreditCost({
  accessLevel,
  prices,
  platformSettings,
  modelMarkupOverride,
  now,
  resolution,
  audio,
  durationSeconds,
  tokenCount,
  creditCostOverride,
  hasReferenceVideo,
  referenceVideoSeconds,
}: {
  accessLevel?: AccessLevel | null;
  prices: ModelPrice[];
  platformSettings: PlatformPricingSettings | null;
  modelMarkupOverride: ModelMarkupOverride | null;
  now?: Date | string;
  resolution?: string | null;
  audio?: boolean | null;
  durationSeconds: number;
  tokenCount?: number;
  creditCostOverride?: number | null;
  hasReferenceVideo?: boolean;
  referenceVideoSeconds?: number | null;
}): CreditCostResult {
  if (creditCostOverride !== null && creditCostOverride !== undefined) {
    return {
      credits: Math.max(0, creditCostOverride),
      source: "override",
      advancedOverrideApplied: true,
    };
  }

  const providerResult = resolveProviderCost({
    prices,
    now,
    resolution,
    audio,
    durationSeconds,
    tokenCount,
    hasReferenceVideo,
    referenceVideoSeconds,
  });

  if (providerResult.source === "missing_price") {
    if (accessLevel === "FREE") {
      return {
        credits: 0,
        source: "free",
        providerCostMicros: 0,
        customerPriceMicros: 0,
        markupPercent: 0,
        creditsPerUsd: platformSettings?.creditsPerUsd ?? DEFAULT_CREDITS_PER_USD,
        matchedPriceId: null,
        pricingSettingsVersionId: platformSettings?.id ?? null,
      };
    }
    return {
      credits: 0,
      source: "missing_price",
      providerCostMicros: 0,
      customerPriceMicros: 0,
      markupPercent: 0,
      creditsPerUsd: platformSettings?.creditsPerUsd ?? DEFAULT_CREDITS_PER_USD,
      matchedPriceId: null,
      pricingSettingsVersionId: platformSettings?.id ?? null,
    };
  }

  const creditsPerUsd = platformSettings?.creditsPerUsd ?? DEFAULT_CREDITS_PER_USD;
  const defaultMarkup = platformSettings?.defaultMarkupPercent ?? DEFAULT_MARKUP_PERCENT;

  const markupResult = resolveMarkupPercent({
    modelMarkupOverride,
    defaultMarkupPercent: defaultMarkup,
  });

  const customerPriceResult = resolveCustomerPrice({
    providerCostMicros: providerResult.costMicros,
    markupPercent: markupResult.markupPercent,
  });

  const credits = resolveCredits({
    customerPriceMicros: customerPriceResult.customerPriceMicros,
    creditsPerUsd,
  });

  // FREE templates: provider cost is calculated, but 0 credits are charged
  if (accessLevel === "FREE") {
    return {
      credits: 0,
      source: "free",
      pricePerUnitMicros: providerResult.pricePerUnitMicros,
      providerCostMicros: providerResult.costMicros,
      customerPriceMicros: customerPriceResult.customerPriceMicros,
      markupPercent: markupResult.markupPercent,
      creditsPerUsd,
      matchedPriceId: providerResult.matchedPriceId,
      pricingSettingsVersionId: platformSettings?.id ?? null,
      markupSource: markupResult.source,
      advancedOverrideApplied: false,
    };
  }

  return {
    credits,
    source: "model_price",
    pricePerUnitMicros: providerResult.pricePerUnitMicros,
    providerCostMicros: providerResult.costMicros,
    customerPriceMicros: customerPriceResult.customerPriceMicros,
    markupPercent: markupResult.markupPercent,
    creditsPerUsd,
    matchedPriceId: providerResult.matchedPriceId,
    pricingSettingsVersionId: platformSettings?.id ?? null,
    markupSource: markupResult.source,
    advancedOverrideApplied: false,
  };
}

/**
 * Resolve the complete pricing snapshot for a generation.
 *
 * Returns a `PricingSnapshot` with all calculation details for auditing.
 */
export function resolvePricingSnapshot({
  modelId,
  accessLevel,
  prices,
  platformSettings,
  modelMarkupOverride,
  now,
  resolution,
  audio,
  durationSeconds,
  tokenCount,
  creditCostOverride,
  overrideReason,
  hasReferenceVideo,
  referenceVideoSeconds,
}: {
  modelId: string;
  accessLevel: AccessLevel;
  prices: ModelPrice[];
  platformSettings: PlatformPricingSettings | null;
  modelMarkupOverride: ModelMarkupOverride | null;
  now?: Date | string;
  resolution?: string | null;
  audio?: boolean | null;
  durationSeconds: number;
  tokenCount?: number;
  creditCostOverride?: number | null;
  overrideReason?: string | null;
  hasReferenceVideo?: boolean;
  referenceVideoSeconds?: number | null;
}): PricingSnapshot {
  const nowTs =
    now === undefined
      ? Date.now()
      : typeof now === "string"
        ? new Date(now).getTime()
        : now.getTime();

  const providerResult = resolveProviderCost({
    prices,
    now,
    resolution,
    audio,
    durationSeconds,
    tokenCount,
    hasReferenceVideo,
    referenceVideoSeconds,
  });

  const creditsPerUsd = platformSettings?.creditsPerUsd ?? DEFAULT_CREDITS_PER_USD;
  const defaultMarkup = platformSettings?.defaultMarkupPercent ?? DEFAULT_MARKUP_PERCENT;

  let markupPercent = defaultMarkup;
  let markupSource: "global" | "model-specific" | null = null;
  let advancedOverrideApplied = false;

  if (creditCostOverride !== null && creditCostOverride !== undefined) {
    advancedOverrideApplied = true;
    markupSource = null;
  } else if (providerResult.source === "model_price") {
    const markupResult = resolveMarkupPercent({
      modelMarkupOverride,
      defaultMarkupPercent: defaultMarkup,
    });
    markupPercent = markupResult.markupPercent;
    markupSource = markupResult.source;
  }

  let customerPriceMicros = 0;
  let creditsCharged = 0;

  if (providerResult.source === "missing_price") {
    if (accessLevel === "FREE") {
      customerPriceMicros = 0;
      creditsCharged = 0;
    }
    // PAID with missing_price: creditsCharged stays 0, error handled by caller
  } else {
    const customerPriceResult = resolveCustomerPrice({
      providerCostMicros: providerResult.costMicros,
      markupPercent,
    });
    customerPriceMicros = customerPriceResult.customerPriceMicros;

    if (accessLevel === "FREE") {
      creditsCharged = 0;
    } else {
      creditsCharged = resolveCredits({
        customerPriceMicros,
        creditsPerUsd,
      });
    }
  }

  return {
    modelId,
    matchedPriceId: providerResult.matchedPriceId,
    matchedPriceVariantKey: providerResult.matchedPriceVariantKey,
    pricingType: providerResult.pricingType,
    billingBasis: providerResult.billingBasis,
    billableUnits: providerResult.billableUnits,
    resolution,
    durationSeconds,
    hasReferenceVideo: Boolean(hasReferenceVideo),
    referenceVideoSeconds: referenceVideoSeconds ?? null,
    billableInputSeconds: providerResult.billableInputSeconds,
    billableOutputSeconds: providerResult.billableOutputSeconds,
    matchedPricingRuleId: providerResult.matchedPricingRuleId,
    audio,
    providerCostMicros: providerResult.costMicros,
    markupPercent,
    customerPriceMicros,
    creditsPerUsd,
    creditsCharged,
    accessLevel,
    pricingSettingsVersionId: platformSettings?.id ?? null,
    markupSource,
    advancedOverrideApplied,
    overrideReason,
  };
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
    if (price.effectiveTo) {
      const effectiveToTs = new Date(price.effectiveTo).getTime();
      if (effectiveToTs <= nowTs) return false;
    }
    if (resolution !== undefined) {
      if (price.resolution === undefined || price.resolution === null) {
        // No constraint — matches
      } else if (price.resolution !== resolution) {
        return false;
      }
    }
    if (audio !== undefined) {
      if (price.audio === undefined || price.audio === null) {
        // No constraint — matches
      } else if (price.audio !== audio) {
        return false;
      }
    }
    return true;
  });

  if (applicable.length === 0) return null;

  return applicable.sort(
    (a, b) =>
      new Date(b.effectiveFrom).getTime() -
      new Date(a.effectiveFrom).getTime(),
  )[0];
}
