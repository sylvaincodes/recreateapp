import { describe, expect, it } from "vitest";
import { templateInputSchema } from "./index.js";
import {
  normalizeInputOptions,
  resolveInputValues,
  validateInputDefaultValue,
} from "./template-inputs.js";

function input(overrides: Record<string, unknown> = {}) {
  return {
    key: "subject",
    type: "TEXT",
    label: "Subject",
    required: true,
    mapsTo: "PROMPT_TEXT",
    ...overrides,
  };
}

describe("templateInputSchema default values", () => {
  it("accepts a valid text default", () => {
    const result = templateInputSchema.safeParse(
      input({ config: { defaultValue: "a smiling dentist" } }),
    );
    expect(result.success).toBe(true);
  });

  it("rejects placeholders, @ references, and line breaks in text defaults", () => {
    for (const defaultValue of [
      "{{subject}}",
      "email @clinic",
      "line one\nline two",
    ]) {
      const result = templateInputSchema.safeParse(
        input({ config: { defaultValue } }),
      );
      expect(result.success).toBe(false);
    }
  });

  it("rejects compiler tokens but allows ordinary spacing", () => {
    const token = templateInputSchema.safeParse(
      input({ config: { defaultValue: "use [Image1] here" } }),
    );
    expect(token.success).toBe(false);

    const spacing = templateInputSchema.safeParse(
      input({ config: { defaultValue: "a  smiling   dentist" } }),
    );
    expect(spacing.success).toBe(true);
  });

  it("rejects text defaults longer than the configured max length", () => {
    const result = templateInputSchema.safeParse(
      input({ config: { defaultValue: "too long", maxLength: 3 } }),
    );
    expect(result.success).toBe(false);
  });

  it("requires SELECT defaults to match an option", () => {
    const valid = templateInputSchema.safeParse(
      input({
        type: "SELECT",
        config: { options: ["calm wave", "storm"], defaultValue: "storm" },
      }),
    );
    expect(valid.success).toBe(true);

    const invalid = templateInputSchema.safeParse(
      input({
        type: "SELECT",
        config: { options: ["calm wave", "storm"], defaultValue: "sunny" },
      }),
    );
    expect(invalid.success).toBe(false);
  });

  it("accepts comma-separated SELECT options from the admin form", () => {
    const result = templateInputSchema.safeParse(
      input({
        type: "SELECT",
        config: { options: "calm wave, storm", defaultValue: "storm" },
      }),
    );
    expect(result.success).toBe(true);
  });

  it("validates NUMBER defaults against min and max", () => {
    const valid = templateInputSchema.safeParse(
      input({ type: "NUMBER", config: { min: 1, max: 10, defaultValue: 5 } }),
    );
    expect(valid.success).toBe(true);

    const invalid = templateInputSchema.safeParse(
      input({ type: "NUMBER", config: { min: 1, max: 10, defaultValue: 11 } }),
    );
    expect(invalid.success).toBe(false);
  });

  it("requires TOGGLE defaults to be boolean", () => {
    const valid = templateInputSchema.safeParse(
      input({ type: "TOGGLE", config: { defaultValue: false } }),
    );
    expect(valid.success).toBe(true);

    const invalid = templateInputSchema.safeParse(
      input({ type: "TOGGLE", config: { defaultValue: "false" } }),
    );
    expect(invalid.success).toBe(false);
  });

  it("rejects defaults on image inputs", () => {
    const result = templateInputSchema.safeParse(
      input({
        key: "hero",
        type: "IMAGE",
        mapsTo: "REFERENCE_IMAGE",
        config: { defaultValue: "https://example.com/hero.png" },
      }),
    );
    expect(result.success).toBe(false);
  });
});

describe("validateInputDefaultValue", () => {
  it("returns null when there is no default", () => {
    expect(validateInputDefaultValue({ type: "TEXT" })).toBeNull();
  });

  it("ignores defaults for image inputs in resolution", () => {
    expect(
      validateInputDefaultValue({
        type: "IMAGE",
        mapsTo: "REFERENCE_IMAGE",
        config: { defaultValue: "https://example.com/hero.png" },
      }),
    ).toContain("Image");
  });
});

describe("normalizeInputOptions", () => {
  it("supports arrays and comma-separated strings", () => {
    expect(normalizeInputOptions([" one ", "", "two"])).toEqual(["one", "two"]);
    expect(normalizeInputOptions(" one, two ,, ")).toEqual(["one", "two"]);
  });
});

describe("resolveInputValues", () => {
  it("uses defaults for missing optional values", () => {
    const result = resolveInputValues(
      [
        {
          key: "subject",
          type: "TEXT",
          required: false,
          config: { defaultValue: "a smiling dentist" },
        },
      ],
      {},
    );

    expect(result).toEqual({
      values: { subject: "a smiling dentist" },
      missingRequired: [],
    });
  });

  it("reports missing required values without defaults", () => {
    const result = resolveInputValues(
      [{ key: "subject", type: "TEXT", required: true }],
      {},
    );

    expect(result.missingRequired).toEqual(["subject"]);
  });

  it("treats blank required text as missing", () => {
    const result = resolveInputValues(
      [{ key: "subject", type: "TEXT", required: true }],
      { subject: "   " },
    );

    expect(result.missingRequired).toEqual(["subject"]);
  });

  it("does not overwrite supplied values", () => {
    const result = resolveInputValues(
      [
        {
          key: "subject",
          type: "TEXT",
          required: false,
          config: { defaultValue: "example" },
        },
      ],
      { subject: "custom" },
    );

    expect(result.values.subject).toBe("custom");
  });

  it("never applies defaults to image inputs", () => {
    const result = resolveInputValues(
      [
        {
          key: "hero",
          type: "IMAGE",
          mapsTo: "REFERENCE_IMAGE",
          required: false,
          config: { defaultValue: "https://example.com/hero.png" },
        },
      ],
      {},
    );

    expect(result.values).toEqual({});
    expect(result.missingRequired).toEqual([]);
  });

  it("uses an empty string for optional values without defaults", () => {
    const result = resolveInputValues(
      [{ key: "camera", type: "TEXT", required: false }],
      {},
    );

    expect(result.values.camera).toBe("");
  });
});
