import { describe, expect, it } from "vitest"
import {
  isReservedSlug,
  normalizeSlug,
  slugSchema,
  suggestSlug,
} from "./slug.js"

describe("normalizeSlug", () => {
  it("lowercases and hyphenates", () => {
    expect(normalizeSlug("Ocean Wave Cinematic")).toBe("ocean-wave-cinematic")
  })

  it("removes diacritics", () => {
    expect(normalizeSlug("Café Déjà Vu")).toBe("cafe-deja-vu")
  })

  it("collapses and trims separators", () => {
    expect(normalizeSlug("  --Hello,   World!! -- ")).toBe("hello-world")
  })

  it("falls back when empty", () => {
    expect(normalizeSlug("!!!")).toBe("template")
  })

  it("caps length without a trailing hyphen", () => {
    const slug = normalizeSlug("a".repeat(59) + " b")
    expect(slug.length).toBeLessThanOrEqual(60)
    expect(slug.endsWith("-")).toBe(false)
  })
})

describe("slugSchema", () => {
  it("accepts canonical slugs", () => {
    expect(slugSchema.parse("ocean-wave-2")).toBe("ocean-wave-2")
  })

  it("rejects double hyphens, uppercase, and reserved slugs", () => {
    expect(slugSchema.safeParse("ocean--wave").success).toBe(false)
    expect(slugSchema.safeParse("Ocean Wave").success).toBe(false)
    expect(slugSchema.safeParse("admin").success).toBe(false)
  })

  it("identifies reserved slugs", () => {
    expect(isReservedSlug("new")).toBe(true)
    expect(isReservedSlug("templates")).toBe(false)
  })
})

describe("suggestSlug", () => {
  it("appends the next available attempt", () => {
    expect(suggestSlug("Ocean Wave")).toBe("ocean-wave-2")
  })

  it("keeps the suffix within the length limit", () => {
    const suggested = suggestSlug("a".repeat(80))
    expect(suggested.length).toBeLessThanOrEqual(60)
    expect(suggested.endsWith("-2")).toBe(true)
  })
})
