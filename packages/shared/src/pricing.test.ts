import { describe, expect, it } from "vitest";
import {
  calculateCreditCost,
  resolveCreditCost,
  selectModelPrice,
} from "./pricing.js";

const basePrice: any = {
  id: "price-1",
  modelId: "model-1",
  effectiveFrom: "2026-11-01T00:00:00Z",
  resolution: "1080p",
  audio: false,
  pricePerMicros: 1000,
  createdAt: "2026-11-01T00:00:00Z",
};

describe("resolveCreditCost", () => {
  it("explicit override wins", () => {
    const result = resolveCreditCost({
      prices: [basePrice],
      accessLevel: "PAID",
      durationSeconds: 10,
      creditCostOverride: 7,
    });
    expect(result).toEqual({ credits: 7, source: "override" });
  });

  it("model price is used when no override", () => {
    const result = resolveCreditCost({
      prices: [basePrice],
      accessLevel: "PAID",
      durationSeconds: 5,
    });
    expect(result.source).toBe("model_price");
    expect(result.pricePerMicros).toBe(1000);
    // ceil(1000 * 5 / 1e6) = ceil(0.005) = 1
    expect(result.credits).toBe(1);
  });

  it("FREE access level with no price => 0 credits", () => {
    const result = resolveCreditCost({
      prices: [],
      accessLevel: "FREE",
      durationSeconds: 10,
    });
    expect(result).toEqual({ credits: 0, source: "free" });
  });

  it("PAID with no price => missing_price (not silently free)", () => {
    const result = resolveCreditCost({
      prices: [],
      accessLevel: "PAID",
      durationSeconds: 10,
    });
    expect(result.source).toBe("missing_price");
  });

  it("later effective price wins over earlier", () => {
    const result = resolveCreditCost({
      prices: [
        { ...basePrice, id: "p-early", effectiveFrom: "2026-10-01T00:00:00Z", pricePerMicros: 500 },
        { ...basePrice, id: "p-late", effectiveFrom: "2026-11-01T00:00:00Z", pricePerMicros: 2000 },
      ],
      accessLevel: "PAID",
      durationSeconds: 5,
    });
    expect(result.pricePerMicros).toBe(2000);
  });

  it("duration in micros rounds up", () => {
    const result = resolveCreditCost({
      prices: [{ ...basePrice, pricePerMicros: 1_500_000 }],
      accessLevel: "PAID",
      durationSeconds: 1,
    });
    // ceil(1_500_000 * 1 / 1e6) = ceil(1.5) = 2
    expect(result.credits).toBe(2);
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
