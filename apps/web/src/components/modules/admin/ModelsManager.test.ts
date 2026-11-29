import { describe, expect, it } from "vitest"
import { normalizeProviderKey } from "./provider-key"

describe("admin model provider key", () => {
  it("normalizes lowercase input to the uppercase API value", () => {
    expect(normalizeProviderKey("fal")).toBe("FAL")
    expect(normalizeProviderKey(" kie ")).toBe("KIE")
  })

  it("rejects unknown provider keys", () => {
    expect(() => normalizeProviderKey("unknown")).toThrow("Invalid provider key")
  })
})
