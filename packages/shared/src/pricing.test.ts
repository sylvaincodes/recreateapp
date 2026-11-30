import { describe, expect, it } from "vitest";
import {
  calculateCreditCost,
  resolveCreditCost,
  resolveCredits,
  resolveCustomerPrice,
  resolveMarkupPercent,
  resolveMegapixels,
  resolvePricingSnapshot,
  resolveProviderCost,
  selectModelPrice,
} from "./pricing.js";
import { referenceVideoSecondsFromVersion } from "./pricing-rules.js";

const basePrice: any = {
  id: "price-1",
  modelId: "model-1",
  pricingType: "PER_SECOND",
  billingBasis: "OUTPUT",
  resolution: "1080p",
  audio: false,
  pricePerUnitMicros: 1000,
  variantKey: "default",
  effectiveFrom: "2026-11-01T00:00:00Z",
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
};

const defaultPlatformSettings: any = {
  id: "settings-1",
  creditsPerUsd: 100,
  defaultMarkupPercent: 30,
  effectiveFrom: "2026-11-01T00:00:00Z",
  createdAt: "2026-11-01T00:00:00Z",
  updatedAt: "2026-11-01T00:00:00Z",
};

const seedancePrice: any = {
  ...basePrice,
  pricePerUnitMicros: 19000,
  pricingConfig: {
    version: 1,
    rules: [
      {
        id: "no-video",
        when: { hasReferenceVideo: false },
        billingBasis: "OUTPUT",
        rateMicros: 19000,
      },
      {
        id: "with-video",
        when: { hasReferenceVideo: true },
        billingBasis: "INPUT_AND_OUTPUT",
        rateMicros: 12000,
      },
    ],
  },
};

describe("resolveMegapixels", () => {
  it("parses 1920x1080 to ~2.07 megapixels", () => {
    expect(resolveMegapixels("1920x1080")).toBeCloseTo(2.0736, 4);
  });

  it("parses 1280x720 to 0.9216 megapixels", () => {
    expect(resolveMegapixels("1280x720")).toBeCloseTo(0.9216, 4);
  });

  it("returns null for invalid format", () => {
    expect(resolveMegapixels("1080p")).toBeNull();
    expect(resolveMegapixels("")).toBeNull();
    expect(resolveMegapixels(undefined)).toBeNull();
  });
});

describe("referenceVideoSecondsFromVersion", () => {
  it("prefers the TemplateVersion column over legacy modelParams", () => {
    expect(
      referenceVideoSecondsFromVersion({
        referenceVideoDurationSec: 8,
        modelParams: { referenceVideoDurationSec: 5 },
      }),
    ).toBe(8);
  });

  it("falls back to legacy modelParams", () => {
    expect(
      referenceVideoSecondsFromVersion({
        referenceVideoDurationSec: null,
        modelParams: { referenceVideoDurationSec: 5 },
      }),
    ).toBe(5);
  });
});

describe("resolveProviderCost", () => {
  it("PER_SECOND OUTPUT calculates costMicros", () => {
    const result = resolveProviderCost({
      prices: [basePrice],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 10,
    });
    expect(result.source).toBe("model_price");
    expect(result.pricingType).toBe("PER_SECOND");
    expect(result.billingBasis).toBe("OUTPUT");
    expect(result.pricePerUnitMicros).toBe(1000);
    expect(result.billableUnits).toBe(10);
    expect(result.costMicros).toBe(10000);
  });

  it("INPUT_AND_OUTPUT bills actual input plus output seconds", () => {
    const result = resolveProviderCost({
      prices: [{ ...basePrice, billingBasis: "INPUT_AND_OUTPUT" }],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 8,
      hasReferenceVideo: true,
      referenceVideoSeconds: 3,
    });
    expect(result.costMicros).toBe(11000);
    expect(result.billableInputSeconds).toBe(3);
    expect(result.billableOutputSeconds).toBe(8);
    expect(result.billingBasis).toBe("INPUT_AND_OUTPUT");
  });

  it("requires a reference duration for legacy INPUT_AND_OUTPUT pricing", () => {
    const result = resolveProviderCost({
      prices: [{ ...basePrice, billingBasis: "INPUT_AND_OUTPUT" }],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 10,
    });
    expect(result.source).toBe("missing_price");
    expect(result.costMicros).toBe(0);
  });

  it("PER_VIDEO charges flat regardless of duration", () => {
    const result = resolveProviderCost({
      prices: [{ ...basePrice, pricingType: "PER_VIDEO", pricePerUnitMicros: 500000 }],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 60,
    });
    expect(result.costMicros).toBe(500000);
    expect(result.billableUnits).toBe(1);
  });

  it("PER_MEGAPIXEL calculates from resolution", () => {
    const result = resolveProviderCost({
      prices: [
        {
          ...basePrice,
          pricingType: "PER_MEGAPIXEL",
          pricePerUnitMicros: 100000,
          resolution: undefined,
        },
      ],
      now: "2026-11-02T00:00:00Z",
      resolution: "1920x1080",
      audio: false,
      durationSeconds: 10,
    });
    expect(result.costMicros).toBe(Math.ceil(100000 * 2.0736));
    expect(result.billableUnits).toBeCloseTo(2.0736, 4);
  });

  it("matches resolution variant when specified", () => {
    const result = resolveProviderCost({
      prices: [
        { ...basePrice, id: "p-720", resolution: "720p", pricePerUnitMicros: 500 },
        { ...basePrice, id: "p-1080", resolution: "1080p", pricePerUnitMicros: 1000 },
      ],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 10,
    });
    expect(result.pricePerUnitMicros).toBe(1000);
  });

  it("returns missing_price when no applicable price", () => {
    const result = resolveProviderCost({
      prices: [],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 10,
    });
    expect(result.source).toBe("missing_price");
    expect(result.costMicros).toBe(0);
  });

  it("respects effectiveTo dates", () => {
    const result = resolveProviderCost({
      prices: [
        {
          ...basePrice,
          id: "p-expired",
          effectiveFrom: "2026-10-01T00:00:00Z",
          effectiveTo: "2026-10-31T23:59:59Z",
        },
        {
          ...basePrice,
          id: "p-current",
          effectiveFrom: "2026-11-01T00:00:00Z",
        },
      ],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 10,
    });
    expect(result.pricePerUnitMicros).toBe(1000);
  });

  it("does not silently fall back to different audio variant", () => {
    const result = resolveProviderCost({
      prices: [{ ...basePrice, audio: true, pricePerUnitMicros: 2000 }],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 10,
    });
    expect(result.source).toBe("missing_price");
  });

  it("bills input plus output with the with-video rule", () => {
    const result = resolveProviderCost({
      prices: [seedancePrice],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 8,
      hasReferenceVideo: true,
      referenceVideoSeconds: 8,
    });

    expect(result.source).toBe("model_price");
    expect(result.costMicros).toBe(192000);
    expect(result.billableInputSeconds).toBe(8);
    expect(result.billableOutputSeconds).toBe(8);
    expect(result.matchedPricingRuleId).toBe("with-video");
  });

  it("bills output only with the without-video rule", () => {
    const result = resolveProviderCost({
      prices: [seedancePrice],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 8,
      hasReferenceVideo: false,
    });

    expect(result.costMicros).toBe(152000);
    expect(result.billableInputSeconds).toBe(0);
    expect(result.billableOutputSeconds).toBe(8);
    expect(result.matchedPricingRuleId).toBe("no-video");
  });

  it("requires input seconds when a matched rule bills input", () => {
    const result = resolveProviderCost({
      prices: [seedancePrice],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 8,
      hasReferenceVideo: true,
    });

    expect(result.source).toBe("missing_price");
    expect(result.costMicros).toBe(0);
  });

  it("bills input only for video edit rules", () => {
    const result = resolveProviderCost({
      prices: [
        {
          ...basePrice,
          pricePerUnitMicros: 45000,
          pricingConfig: {
            version: 1,
            rules: [
              {
                id: "video-edit",
                when: { hasReferenceVideo: true },
                billingBasis: "INPUT",
                rateMicros: 45000,
              },
            ],
          },
        },
      ],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 8,
      hasReferenceVideo: true,
      referenceVideoSeconds: 8,
    });

    expect(result.costMicros).toBe(360000);
    expect(result.billableInputSeconds).toBe(8);
    expect(result.billableOutputSeconds).toBe(0);
  });

  it("still accepts legacy seconds rules", () => {
    const result = resolveProviderCost({
      prices: [
        {
          ...basePrice,
          pricingConfig: {
            version: 1,
            rules: [
              {
                id: "legacy-with-video",
                when: { hasReferenceVideo: true },
                seconds: "input_plus_output",
                rateMicros: 12000,
              },
            ],
          },
        },
      ],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 8,
      hasReferenceVideo: true,
      referenceVideoSeconds: 3,
    });

    expect(result.costMicros).toBe(132000);
    expect(result.billingBasis).toBe("INPUT_AND_OUTPUT");
    expect(result.billableInputSeconds).toBe(3);
    expect(result.billableOutputSeconds).toBe(8);
  });

  it("supports separate input and output rates", () => {
    const result = resolveProviderCost({
      prices: [
        {
          ...basePrice,
          pricingConfig: {
            version: 1,
            rules: [
              {
                id: "separate",
                when: { hasReferenceVideo: true },
                mode: "separate",
                billingBasis: "INPUT_AND_OUTPUT",
                inputRateMicros: 10000,
                outputRateMicros: 30000,
              },
            ],
          },
        },
      ],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 5,
      hasReferenceVideo: true,
      referenceVideoSeconds: 3,
    });

    expect(result.costMicros).toBe(180000);
    expect(result.billableInputSeconds).toBe(3);
    expect(result.billableOutputSeconds).toBe(5);
  });

  it("supports fixed-price rules", () => {
    const result = resolveProviderCost({
      prices: [
        {
          ...basePrice,
          pricingConfig: {
            version: 1,
            rules: [
              {
                id: "fixed",
                when: { hasReferenceVideo: false },
                mode: "fixed",
                fixedMicros: 250000,
              },
            ],
          },
        },
      ],
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
      audio: false,
      durationSeconds: 60,
    });

    expect(result.costMicros).toBe(250000);
    expect(result.billableUnits).toBe(1);
  });
});

describe("resolveCustomerPrice", () => {
  it("applies 30% markup to $4.73 provider cost", () => {
    const result = resolveCustomerPrice({
      providerCostMicros: 4_730_000,
      markupPercent: 30,
    });
    // ceil(4730000 × 130 / 100) = ceil(6149000) = 6149000 micros = $6.149
    expect(result.customerPriceMicros).toBe(6_149_000);
  });

  it("applies 0% markup when markupPercent is 0", () => {
    const result = resolveCustomerPrice({
      providerCostMicros: 1_000_000,
      markupPercent: 0,
    });
    expect(result.customerPriceMicros).toBe(1_000_000);
  });

  it("rounds up fractional micros", () => {
    const result = resolveCustomerPrice({
      providerCostMicros: 1_000_001,
      markupPercent: 0,
    });
    expect(result.customerPriceMicros).toBe(1_000_001);
  });
});

describe("resolveCredits", () => {
  it("converts $6.149 to 615 credits at 100 credits/USD", () => {
    const result = resolveCredits({
      customerPriceMicros: 6_149_000,
      creditsPerUsd: 100,
    });
    // ceil(6149000 × 100 / 1_000_000) = ceil(614.9) = 615
    expect(result).toBe(615);
  });

  it("converts $1.00 to 100 credits at 100 credits/USD", () => {
    const result = resolveCredits({
      customerPriceMicros: 1_000_000,
      creditsPerUsd: 100,
    });
    expect(result).toBe(100);
  });

  it("rounds up fractional credits", () => {
    const result = resolveCredits({
      customerPriceMicros: 1_000_001,
      creditsPerUsd: 100,
    });
    // ceil(1000001 × 100 / 1e6) = ceil(100.0001) = 101
    expect(result).toBe(101);
  });
});

describe("resolveMarkupPercent", () => {
  it("uses global default when no model override", () => {
    const result = resolveMarkupPercent({
      modelMarkupOverride: null,
      defaultMarkupPercent: 30,
    });
    expect(result.markupPercent).toBe(30);
    expect(result.source).toBe("global");
  });

  it("uses model-specific override when available", () => {
    const result = resolveMarkupPercent({
      modelMarkupOverride: {
  id: "override-1",
  modelId: "model-1",
  markupPercent: 50,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  createdBy: "user-1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
},
      defaultMarkupPercent: 30,
    });
    expect(result.markupPercent).toBe(50);
    expect(result.source).toBe("model-specific");
  });
});

describe("resolveCreditCost", () => {
  const platformSettings = defaultPlatformSettings;

  it("explicit override wins", () => {
    const result = resolveCreditCost({
      prices: [basePrice],
      accessLevel: "PAID",
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
      creditCostOverride: 7,
    });
    expect(result.credits).toBe(7);
    expect(result.source).toBe("override");
    expect(result.advancedOverrideApplied).toBe(true);
  });

  it("model price is used when no override", () => {
    const result = resolveCreditCost({
      prices: [basePrice],
      accessLevel: "PAID",
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 5,
    });
    expect(result.source).toBe("model_price");
    expect(result.pricePerUnitMicros).toBe(1000);
    // ceil(1000 * 5 / 1e6) = ceil(0.005) = 1 credit
    expect(result.credits).toBe(1);
  });

  it("FREE access level with no price => 0 credits", () => {
    const result = resolveCreditCost({
      prices: [],
      accessLevel: "FREE",
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
    });
    expect(result.credits).toBe(0);
    expect(result.source).toBe("free");
  });

  it("PAID with no price => missing_price (not silently free)", () => {
    const result = resolveCreditCost({
      prices: [],
      accessLevel: "PAID",
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
    });
    expect(result.source).toBe("missing_price");
  });

  it("later effective price wins over earlier", () => {
    const result = resolveCreditCost({
      prices: [
        { ...basePrice, id: "p-early", effectiveFrom: "2026-10-01T00:00:00Z", pricePerUnitMicros: 500 },
        { ...basePrice, id: "p-late", effectiveFrom: "2026-11-01T00:00:00Z", pricePerUnitMicros: 2000 },
      ],
      accessLevel: "PAID",
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 5,
    });
    expect(result.pricePerUnitMicros).toBe(2000);
  });

  it("duration in micros rounds up", () => {
    const result = resolveCreditCost({
      prices: [{ ...basePrice, pricePerUnitMicros: 1_500_000 }],
      accessLevel: "PAID",
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 1,
    });
    // providerCostMicros = 1_500_000 ($1.50)
    // customerPriceMicros = ceil(1_500_000 × 130 / 100) = 1_950_000 ($1.95)
    // credits = ceil(1_950_000 × 100 / 1e6) = ceil(195) = 195
    expect(result.providerCostMicros).toBe(1_500_000);
    expect(result.customerPriceMicros).toBe(1_950_000);
    expect(result.credits).toBe(195);
  });

  it("applies 30% markup to $4.73 provider cost → 615 credits", () => {
    const result = resolveCreditCost({
      prices: [{ ...basePrice, pricePerUnitMicros: 473_000 }],
      accessLevel: "PAID",
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
    });
    // providerCostMicros = 473000 × 10 = 4730000 ($4.73)
    // customerPriceMicros = ceil(4730000 × 130 / 100) = 6149000 ($6.149)
    // credits = ceil(6149000 × 100 / 1e6) = ceil(614.9) = 615
    expect(result.providerCostMicros).toBe(4_730_000);
    expect(result.customerPriceMicros).toBe(6_149_000);
    expect(result.markupPercent).toBe(30);
    expect(result.creditsPerUsd).toBe(100);
    expect(result.credits).toBe(615);
    expect(result.markupSource).toBe("global");
  });

  it("applies model-specific markup override (50%) instead of global (30%)", () => {
    const modelOverride: any = { markupPercent: 50 };
    const result = resolveCreditCost({
      prices: [{ ...basePrice, pricePerUnitMicros: 473_000 }],
      accessLevel: "PAID",
      platformSettings,
      modelMarkupOverride: modelOverride,
      durationSeconds: 10,
    });
    // providerCostMicros = 4730000 ($4.73)
    // customerPriceMicros = ceil(4730000 × 150 / 100) = 7095000 ($7.095)
    // credits = ceil(7095000 × 100 / 1e6) = ceil(709.5) = 710
    expect(result.markupPercent).toBe(50);
    expect(result.markupSource).toBe("model-specific");
    expect(result.credits).toBe(710);
  });

  it("FREE template: provider cost calculated but 0 credits charged", () => {
    const result = resolveCreditCost({
      prices: [{ ...basePrice, pricePerUnitMicros: 473_000 }],
      accessLevel: "FREE",
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
    });
    expect(result.providerCostMicros).toBe(4_730_000);
    expect(result.source).toBe("free");
    expect(result.credits).toBe(0);
  });
});

describe("resolvePricingSnapshot", () => {
  const platformSettings = defaultPlatformSettings;

  it("returns complete snapshot for PAID generation", () => {
    const result = resolvePricingSnapshot({
      modelId: "model-1",
      accessLevel: "PAID",
      prices: [{ ...basePrice, pricePerUnitMicros: 473_000 }],
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
    });

    expect(result.modelId).toBe("model-1");
    expect(result.accessLevel).toBe("PAID");
    expect(result.providerCostMicros).toBe(4_730_000);
    expect(result.markupPercent).toBe(30);
    expect(result.customerPriceMicros).toBe(6_149_000);
    expect(result.creditsPerUsd).toBe(100);
    expect(result.creditsCharged).toBe(615);
    expect(result.pricingType).toBe("PER_SECOND");
    expect(result.billingBasis).toBe("OUTPUT");
    expect(result.markupSource).toBe("global");
    expect(result.advancedOverrideApplied).toBe(false);
  });

  it("FREE template: provider cost calculated, 0 credits charged", () => {
    const result = resolvePricingSnapshot({
      modelId: "model-1",
      accessLevel: "FREE",
      prices: [{ ...basePrice, pricePerUnitMicros: 473_000 }],
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
    });

    expect(result.accessLevel).toBe("FREE");
    expect(result.providerCostMicros).toBe(4_730_000);
    expect(result.customerPriceMicros).toBe(6_149_000);
    expect(result.creditsCharged).toBe(0);
  });

  it("includes pricing settings version ID in snapshot", () => {
    const result = resolvePricingSnapshot({
      modelId: "model-1",
      accessLevel: "PAID",
      prices: [basePrice],
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
    });

    expect(result.pricingSettingsVersionId).toBe("settings-1");
  });

  it("missing price for PAID returns missing_price with no credits", () => {
    const result = resolvePricingSnapshot({
      modelId: "model-1",
      accessLevel: "PAID",
      prices: [],
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 10,
    });

    expect(result.providerCostMicros).toBe(0);
    expect(result.creditsCharged).toBe(0);
    expect(result.pricingType).toBe("PER_SECOND");
  });

  it("records reference-video billing details in the snapshot", () => {
    const result = resolvePricingSnapshot({
      modelId: "model-1",
      accessLevel: "PAID",
      prices: [seedancePrice],
      platformSettings,
      modelMarkupOverride: null,
      durationSeconds: 8,
      hasReferenceVideo: true,
      referenceVideoSeconds: 8,
    });

    expect(result.providerCostMicros).toBe(192000);
    expect(result.hasReferenceVideo).toBe(true);
    expect(result.referenceVideoSeconds).toBe(8);
    expect(result.billableInputSeconds).toBe(8);
    expect(result.billableOutputSeconds).toBe(8);
    expect(result.matchedPricingRuleId).toBe("with-video");
  });
});

describe("selectModelPrice", () => {
  it("returns null when no applicable price", () => {
    expect(selectModelPrice({ prices: [], now: "2026-11-02T00:00:00Z" })).toBeNull();
  });

  it("matches resolution and filters future prices", () => {
    const prices = [
      { ...basePrice, effectiveFrom: "2026-12-01T00:00:00Z", resolution: "1080p" },
      { ...basePrice, effectiveFrom: "2026-10-01T00:00:00Z", resolution: "720p" },
      { ...basePrice, effectiveFrom: "2026-11-01T00:00:00Z", resolution: "1080p" },
    ];
    const result = selectModelPrice({
      prices,
      now: "2026-11-02T00:00:00Z",
      resolution: "1080p",
    });
    expect(result?.resolution).toBe("1080p");
    expect(result?.effectiveFrom).toBe("2026-11-01T00:00:00Z");
  });
});

describe("calculateCreditCost", () => {
  it("rounds up and applies override", () => {
    expect(calculateCreditCost({ pricePerMicros: 1_500_000, durationSeconds: 1, creditCostOverride: 3 })).toBe(5);
  });
});
