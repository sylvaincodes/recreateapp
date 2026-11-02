import { describe, expect, it } from "vitest"
import {
  compilePrompt,
  extractPlaceholders,
  neutralizeValue,
  validateTemplateBindings,
} from "./placeholders.js"

const kling = {
  maxReferenceImages: 4,
  referenceSyntax: {
    token: "@Image{n}",
    startIndex: 1,
    requiresMention: true,
  },
}

describe("extractPlaceholders", () => {
  it("finds text and image placeholders in order", () => {
    const result = extractPlaceholders("A {{subject}} near @hero and @hero.")
    expect(result.text.map((item) => item.key)).toEqual(["subject"])
    expect(result.images.map((item) => item.key)).toEqual(["hero"])
    expect(result.issues).toEqual([])
  })

  it("ignores emails and escaped at signs", () => {
    const result = extractPlaceholders("mail user@example.com or @@hero")
    expect(result.images).toEqual([])
  })

  it("flags invalid and overlong keys", () => {
    const invalid = extractPlaceholders("{{Hero}} @Hero")
    expect(invalid.issues.filter((issue) => issue.code === "invalid_key")).toHaveLength(2)

    const tooLong = extractPlaceholders(`@${"a".repeat(33)}`)
    expect(tooLong.issues.some((issue) => issue.code === "key_too_long")).toBe(true)
  })

  it("flags a key used in both forms", () => {
    const result = extractPlaceholders("{{hero}} and @hero")
    expect(result.issues.some((issue) => issue.code === "key_in_both_forms")).toBe(true)
  })
})

describe("validateTemplateBindings", () => {
  it("reports missing, unused, and mismatched inputs", () => {
    const result = validateTemplateBindings(
      "{{subject}} and @hero and {{ghost}}",
      [
        { key: "subject", type: "TEXT", mapsTo: "PROMPT_TEXT" },
        { key: "hero", type: "TEXT", mapsTo: "PROMPT_TEXT" },
        { key: "unused", type: "TEXT", mapsTo: "PROMPT_TEXT" },
      ],
      kling,
    )
    const codes = result.issues.map((issue) => issue.code)
    expect(codes).toContain("missing_input")
    expect(codes).toContain("image_on_text_input")
    expect(codes).toContain("unused_input")
  })

  it("enforces reference image limits", () => {
    const inputs = Array.from({ length: 5 }, (_, index) => ({
      key: `ref_${index}`,
      type: "IMAGE",
      mapsTo: "REFERENCE_IMAGE",
      slot: index,
    }))
    const prompt = inputs.map((input) => `@${input.key}`).join(" ")
    const result = validateTemplateBindings(prompt, inputs, kling)
    expect(result.issues.some((issue) => issue.code === "too_many_images")).toBe(true)
  })

  it("requires a documented syntax for image mentions", () => {
    const result = validateTemplateBindings(
      "@hero",
      [{ key: "hero", type: "IMAGE", mapsTo: "REFERENCE_IMAGE" }],
      { maxReferenceImages: 1 },
    )
    expect(result.issues.some((issue) => issue.code === "missing_reference_syntax")).toBe(true)
  })

  it("does not flag start/end frames as unused", () => {
    const result = validateTemplateBindings(
      "{{subject}}",
      [
        { key: "subject", type: "TEXT", mapsTo: "PROMPT_TEXT" },
        { key: "start", type: "IMAGE", mapsTo: "START_FRAME" },
      ],
      kling,
    )
    expect(result.issues.some((issue) => issue.code === "unused_input")).toBe(false)
  })
})

describe("compilePrompt", () => {
  it("replaces text and translates image mentions to model tokens", () => {
    const result = compilePrompt({
      template: "{{subject}} dances with @hero and @extra",
      values: { subject: "A cat" },
      inputs: [
        { key: "subject", type: "TEXT", mapsTo: "PROMPT_TEXT" },
        { key: "hero", type: "IMAGE", mapsTo: "REFERENCE_IMAGE", slot: 0 },
        { key: "extra", type: "IMAGE", mapsTo: "REFERENCE_IMAGE", slot: 1 },
      ],
      capabilities: kling,
    })

    expect(result.prompt).toBe("A cat dances with @Image1 and @Image2")
    expect(result.usedKeys).toEqual(["subject", "hero", "extra"])
    expect(result.unusedKeys).toEqual([])
  })

  it("neutralizes user-supplied syntax and line breaks", () => {
    expect(neutralizeValue("hello @Image1\n[Image2] {{world}} @evil")).toBe(
      "hello world evil",
    )
  })

  it("never re-scans inserted values", () => {
    const result = compilePrompt({
      template: "{{subject}}",
      values: { subject: "{{other}} @hero" },
      inputs: [
        { key: "subject", type: "TEXT", mapsTo: "PROMPT_TEXT" },
        { key: "other", type: "TEXT", mapsTo: "PROMPT_TEXT" },
        { key: "hero", type: "IMAGE", mapsTo: "REFERENCE_IMAGE" },
      ],
      capabilities: kling,
    })

    expect(result.prompt).toBe("other hero")
    expect(result.usedKeys).toEqual(["subject"])
  })
})
