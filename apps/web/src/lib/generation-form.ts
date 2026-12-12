import {
  inputConfigOf,
  inputDefaultValue,
  isImageInput,
  normalizeInputOptions,
} from "@repo/shared"

export interface GenerationFormInputLike {
  key: string
  type: string
  mapsTo?: string | null
  config?: unknown
}

function isTextOrSelect(input: GenerationFormInputLike) {
  const type = input.type.toUpperCase()
  return type === "TEXT" || type === "SELECT"
}

export function generationInputDefaultValue(
  input: GenerationFormInputLike,
): string | undefined {
  if (isImageInput(input) || !isTextOrSelect(input)) return undefined

  const defaultValue = inputDefaultValue(input)
  return defaultValue === undefined || defaultValue === null
    ? undefined
    : String(defaultValue)
}

export function buildGenerationDefaults(
  inputs: GenerationFormInputLike[],
): Record<string, string | null> {
  const values: Record<string, string | null> = {}

  for (const input of inputs) {
    const defaultValue = generationInputDefaultValue(input)
    if (defaultValue !== undefined) {
      values[input.key] = defaultValue
    }
  }

  return values
}

export function withMissingGenerationDefaults(
  current: Record<string, string | null>,
  defaults: Record<string, string | null>,
): Record<string, string | null> {
  let changed = false
  const next = { ...current }

  for (const [key, value] of Object.entries(defaults)) {
    if (next[key] === undefined || next[key] === null) {
      next[key] = value
      changed = true
    }
  }

  return changed ? next : current
}

export function applyGenerationDefaults(
  current: Record<string, string | null>,
  defaults: Record<string, string | null>,
  isNewVersion: boolean,
): Record<string, string | null> {
  return isNewVersion
    ? defaults
    : withMissingGenerationDefaults(current, defaults)
}

export function generationInputPlaceholder(
  input: GenerationFormInputLike,
): string | undefined {
  const placeholder = inputConfigOf(input.config).placeholder
  return typeof placeholder === "string" && placeholder.length > 0
    ? placeholder
    : undefined
}

export function generationInputMaxLength(
  input: GenerationFormInputLike,
): number | undefined {
  const maxLength = inputConfigOf(input.config).maxLength
  return typeof maxLength === "number" &&
    Number.isFinite(maxLength) &&
    maxLength > 0
    ? Math.floor(maxLength)
    : undefined
}

export function generationSelectOptions(
  input: GenerationFormInputLike,
): string[] {
  return normalizeInputOptions(inputConfigOf(input.config).options)
}
