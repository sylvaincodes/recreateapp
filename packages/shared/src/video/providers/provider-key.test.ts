import { describe, expect, it } from "vitest";
import { isProviderKey, parseProviderKey, providerKeySchema } from "./provider-key.js";

describe("provider keys", () => {
  it("accepts uppercase enum values", () => {
    expect(providerKeySchema.parse("FAL")).toBe("FAL");
    expect(providerKeySchema.parse("KIE")).toBe("KIE");
    expect(parseProviderKey("FAL")).toBe("FAL");
    expect(isProviderKey("KIE")).toBe(true);
  });

  it("rejects lowercase and unknown values", () => {
    expect(providerKeySchema.safeParse("fal").success).toBe(false);
    expect(providerKeySchema.safeParse("kie").success).toBe(false);
    expect(providerKeySchema.safeParse("OTHER").success).toBe(false);
    expect(() => parseProviderKey("fal")).toThrow("Invalid provider key");
    expect(isProviderKey("fal")).toBe(false);
  });
});
