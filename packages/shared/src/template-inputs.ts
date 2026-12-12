import { neutralizeValue } from "./placeholders.js";

export const DEFAULT_TEMPLATE_TEXT_MAX_LENGTH = 2_000;

export interface TemplateInputLike {
  key?: string;
  type?: string | null;
  mapsTo?: string | null;
  required?: boolean | null;
  config?: unknown;
}

export interface ResolvedInputValues {
  values: Record<string, unknown>;
  missingRequired: string[];
}

export function inputConfigOf(config: unknown): Record<string, unknown> {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return {};
  }
  return config as Record<string, unknown>;
}

export function normalizeInputOptions(options: unknown): string[] {
  if (Array.isArray(options)) {
    return options
      .map((value) => String(value).trim())
      .filter((value) => value.length > 0);
  }
  if (typeof options === "string") {
    return options
      .split(",")
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
  }
  return [];
}

export function isImageInput(
  input: Pick<TemplateInputLike, "type" | "mapsTo">,
): boolean {
  const type = String(input.type ?? "").toUpperCase();
  const mapsTo = String(input.mapsTo ?? "").toUpperCase();
  return (
    type === "IMAGE" ||
    mapsTo === "REFERENCE_IMAGE" ||
    mapsTo === "START_FRAME" ||
    mapsTo === "END_FRAME"
  );
}

export function inputDefaultValue(input: TemplateInputLike): unknown {
  const config = inputConfigOf(input.config);
  return Object.prototype.hasOwnProperty.call(config, "defaultValue")
    ? config.defaultValue
    : undefined;
}

function textMaxLength(config: Record<string, unknown>): number {
  const configured = config.maxLength;
  return typeof configured === "number" &&
    Number.isFinite(configured) &&
    configured > 0
    ? Math.floor(configured)
    : DEFAULT_TEMPLATE_TEXT_MAX_LENGTH;
}

export function validateInputDefaultValue(
  input: TemplateInputLike,
): string | null {
  const config = inputConfigOf(input.config);
  const value = config.defaultValue;

  if (value === undefined) {
    return null;
  }

  if (isImageInput(input)) {
    return "Image inputs cannot have a default value.";
  }

  switch (String(input.type ?? "").toUpperCase()) {
    case "TEXT": {
      if (typeof value !== "string") {
        return "Text default value must be a string.";
      }
      if (value.length > textMaxLength(config)) {
        return `Text default value must be ${textMaxLength(config)} characters or fewer.`;
      }
      if (/[\r\n]/.test(value)) {
        return "Text default value cannot contain line breaks.";
      }
      if (value.includes("{{") || value.includes("}}") || value.includes("@")) {
        return "Text default value cannot contain placeholders or @ references.";
      }
      if (/[\u0000-\u001F\u007F]/.test(value)) {
        return "Text default value cannot contain control characters.";
      }
      // Ignore whitespace-only differences so legitimate spacing is allowed,
      // but reject model tokens that the compiler would strip out.
      const compressed = value.replace(/\s+/g, " ").trim();
      if (neutralizeValue(compressed) !== compressed) {
        return "Text default value contains characters that are not allowed.";
      }
      return null;
    }

    case "SELECT": {
      if (typeof value !== "string" || value.length === 0) {
        return "Select default value must be text.";
      }
      const options = normalizeInputOptions(config.options);
      if (!options.includes(value)) {
        return "Select default value must match one of the configured options.";
      }
      return null;
    }

    case "NUMBER": {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return "Number default value must be a finite number.";
      }
      if (typeof config.min === "number" && value < config.min) {
        return `Number default value must be at least ${config.min}.`;
      }
      if (typeof config.max === "number" && value > config.max) {
        return `Number default value must be at most ${config.max}.`;
      }
      return null;
    }

    case "TOGGLE": {
      if (typeof value !== "boolean") {
        return "Toggle default value must be true or false.";
      }
      return null;
    }

    default:
      return null;
  }
}

export function resolveInputValues(
  inputs: TemplateInputLike[],
  submitted: Record<string, unknown>,
): ResolvedInputValues {
  const values: Record<string, unknown> = { ...submitted };
  const missingRequired: string[] = [];

  for (const input of inputs) {
    if (!input.key || isImageInput(input)) {
      continue;
    }

    const current = values[input.key];
    const present =
      current !== undefined &&
      current !== null &&
      !(typeof current === "string" && current.trim().length === 0);

    if (present) {
      continue;
    }

    const defaultValue = inputDefaultValue(input);
    if (defaultValue !== undefined) {
      values[input.key] = defaultValue;
      continue;
    }

    if (input.required) {
      missingRequired.push(input.key);
    } else {
      values[input.key] = "";
    }
  }

  return { values, missingRequired };
}
