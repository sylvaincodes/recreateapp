import { describe, expect, it } from "vitest";
import {
  PROVIDER_UNAVAILABLE_MESSAGE,
  providerConfigUpdateSchema,
  reservationStateSchema,
} from "./provider-settings.js";

describe("provider settings schemas", () => {
  it("accepts valid admin updates", () => {
    const parsed = providerConfigUpdateSchema.parse({
      enabled: false,
      dailySpendCapMicros: 5_000_000,
      disabledReason: "  maintenance  ",
    });

    expect(parsed).toEqual({
      enabled: false,
      dailySpendCapMicros: 5_000_000,
      disabledReason: "maintenance",
    });
  });

  it("rejects invalid caps, unknown keys, and long reasons", () => {
    expect(
      providerConfigUpdateSchema.safeParse({
        enabled: true,
        dailySpendCapMicros: -1,
      }).success,
    ).toBe(false);
    expect(
      providerConfigUpdateSchema.safeParse({
        enabled: true,
        dailySpendCapMicros: 1,
        apiKey: "secret",
      }).success,
    ).toBe(false);
    expect(
      providerConfigUpdateSchema.safeParse({
        enabled: false,
        dailySpendCapMicros: 1,
        disabledReason: "x".repeat(501),
      }).success,
    ).toBe(false);
  });

  it("keeps the unavailable message free of provider names", () => {
    expect(PROVIDER_UNAVAILABLE_MESSAGE).not.toMatch(/fal|kie/i);
    expect(reservationStateSchema.parse("RESERVED")).toBe("RESERVED");
    expect(reservationStateSchema.safeParse("UNKNOWN").success).toBe(false);
  });
});
