import { describe, expect, it } from "vitest"
import {
  applyGenerationDefaults,
  buildGenerationDefaults,
  generationInputDefaultValue,
  generationInputMaxLength,
  generationInputPlaceholder,
  generationSelectOptions,
  withMissingGenerationDefaults,
} from "./generation-form"

const textInput = {
  key: "subject",
  type: "TEXT",
  mapsTo: "PROMPT_TEXT",
  config: { defaultValue: "a smiling dentist", placeholder: "Describe it" },
}

const selectInput = {
  key: "weather",
  type: "SELECT",
  mapsTo: "PROMPT_TEXT",
  config: { options: ["calm wave", "storm"], defaultValue: "storm" },
}

const imageInput = {
  key: "hero",
  type: "IMAGE",
  mapsTo: "REFERENCE_IMAGE",
  config: { defaultValue: "https://example.com/hero.png" },
}

describe("buildGenerationDefaults", () => {
  it("prefills text and select defaults", () => {
    expect(buildGenerationDefaults([textInput, selectInput])).toEqual({
      subject: "a smiling dentist",
      weather: "storm",
    })
  })

  it("never prefills image inputs", () => {
    expect(buildGenerationDefaults([imageInput])).toEqual({})
  })
})

describe("withMissingGenerationDefaults", () => {
  it("fills only inputs without a stored value", () => {
    expect(
      withMissingGenerationDefaults(
        { subject: "custom", weather: null },
        { subject: "example", weather: "storm" },
      ),
    ).toEqual({ subject: "custom", weather: "storm" })
  })

  it("returns the same object when every value is already set", () => {
    const current = { subject: "custom", weather: "calm wave" }
    expect(
      withMissingGenerationDefaults(current, {
        subject: "example",
        weather: "storm",
      }),
    ).toBe(current)
  })
})

describe("applyGenerationDefaults", () => {
  it("keeps restored values when the template version is unchanged", () => {
    expect(
      applyGenerationDefaults(
        { subject: "custom" },
        { subject: "example", weather: "storm" },
        false,
      ),
    ).toEqual({ subject: "custom", weather: "storm" })
  })

  it("resets to the new version defaults when the version changes", () => {
    expect(
      applyGenerationDefaults(
        { subject: "old version value", weather: "calm wave" },
        { subject: "new example", weather: "storm" },
        true,
      ),
    ).toEqual({ subject: "new example", weather: "storm" })
  })
})

describe("generation input display helpers", () => {
  it("reads the configured placeholder instead of promptHint", () => {
    expect(generationInputPlaceholder(textInput)).toBe("Describe it")
  })

  it("reads maxLength only when configured", () => {
    expect(
      generationInputMaxLength({
        ...textInput,
        config: { ...textInput.config, maxLength: 40 },
      }),
    ).toBe(40)
    expect(generationInputMaxLength(textInput)).toBeUndefined()
  })

  it("normalizes select options", () => {
    expect(generationSelectOptions(selectInput)).toEqual(["calm wave", "storm"])
  })

  it("prefills the select default and keeps it as the value", () => {
    expect(generationInputDefaultValue(selectInput)).toBe("storm")
  })

  it("does not expose an image default", () => {
    expect(generationInputDefaultValue(imageInput)).toBeUndefined()
  })
})
