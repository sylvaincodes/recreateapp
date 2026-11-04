import { z } from "zod"

export const placeholderKeyPattern = /^[a-z][a-z0-9_]{0,31}$/

export const placeholderKeySchema = z
  .string()
  .regex(
    placeholderKeyPattern,
    "Keys must start with a lowercase letter and contain only lowercase letters, numbers, and underscores (max 32)",
  )

export interface ReferenceSyntax {
  token: string
  startIndex: number
  requiresMention: boolean
  sourceUrl?: string
}

export type PlaceholderKind = "text" | "image"

export interface ExtractedPlaceholder {
  kind: PlaceholderKind
  key: string
  index: number
  raw: string
}

export type PlaceholderIssueCode =
  | "invalid_key"
  | "key_too_long"
  | "malformed_placeholder"
  | "key_in_both_forms"
  | "duplicate_input_key"
  | "missing_input"
  | "missing_value"
  | "text_on_image_input"
  | "image_on_text_input"
  | "unused_input"
  | "too_many_images"
  | "missing_reference_syntax"
  | "missing_reference_mention"

export interface PlaceholderIssue {
  code: PlaceholderIssueCode
  message: string
  hint?: string
  key?: string
  index?: number
}

export interface ExtractPlaceholdersResult {
  text: ExtractedPlaceholder[]
  images: ExtractedPlaceholder[]
  keys: string[]
  issues: PlaceholderIssue[]
}

type ScanSegment =
  | { type: "text"; value: string; index: number }
  | { type: "text_placeholder"; key: string; raw: string; index: number }
  | { type: "image_placeholder"; key: string; raw: string; index: number }

interface ScanResult {
  segments: ScanSegment[]
  issues: PlaceholderIssue[]
}

function hintForKey(key: string): string | undefined {
  if (!key) return "Keys must start with a lowercase letter."
  if (key.length > 32) return "Keys must be 32 characters or fewer."
  if (/[A-Z]/.test(key)) return "Use lowercase letters only."
  if (key.startsWith("_") || /^[0-9]/.test(key)) {
    return "Start with a lowercase letter."
  }
  return "Keys may only contain lowercase letters, numbers, and underscores."
}

function scanTemplate(template: string): ScanResult {
  const segments: ScanSegment[] = []
  const issues: PlaceholderIssue[] = []
  let index = 0
  let textStart = 0

  const flushText = (until: number) => {
    if (until > textStart) {
      segments.push({
        type: "text",
        value: template.slice(textStart, until),
        index: textStart,
      })
    }
  }

  while (index < template.length) {
    const char = template[index]

    if (char === "{" && template[index + 1] === "{") {
      flushText(index)
      const close = template.indexOf("}}", index + 2)
      if (close === -1) {
        issues.push({
          code: "malformed_placeholder",
          index,
          message: "Placeholder is missing a closing }}.",
        })
        segments.push({
          type: "text",
          value: template.slice(index),
          index,
        })
        textStart = template.length
        index = template.length
        break
      }

      const raw = template.slice(index, close + 2)
      const key = template.slice(index + 2, close).trim()

      if (placeholderKeyPattern.test(key)) {
        segments.push({ type: "text_placeholder", key, raw, index })
      } else {
        issues.push({
          code: key.length > 32 ? "key_too_long" : "invalid_key",
          key,
          index,
          message: `Invalid placeholder ${raw}.`,
          hint: hintForKey(key),
        })
        segments.push({ type: "text", value: raw, index })
      }

      index = close + 2
      textStart = index
      continue
    }

    if (char === "@") {
      const previous = index > 0 ? template[index - 1] : ""
      if (previous && /[A-Za-z0-9_@]/.test(previous)) {
        index += 1
        continue
      }

      let cursor = index + 1
      if (cursor >= template.length || !/[A-Za-z0-9_]/.test(template[cursor])) {
        index += 1
        continue
      }

      while (cursor < template.length && /[A-Za-z0-9_]/.test(template[cursor])) {
        cursor += 1
      }

      flushText(index)
      const key = template.slice(index + 1, cursor)
      const raw = template.slice(index, cursor)

      if (placeholderKeyPattern.test(key)) {
        segments.push({ type: "image_placeholder", key, raw, index })
      } else {
        issues.push({
          code: key.length > 32 ? "key_too_long" : "invalid_key",
          key,
          index,
          message: `Invalid image placeholder ${raw}.`,
          hint: hintForKey(key),
        })
        segments.push({ type: "text", value: raw, index })
      }

      index = cursor
      textStart = index
      continue
    }

    index += 1
  }

  flushText(template.length)
  return { segments, issues }
}

export function extractPlaceholders(template: string): ExtractPlaceholdersResult {
  const { segments, issues } = scanTemplate(template)
  const text: ExtractedPlaceholder[] = []
  const images: ExtractedPlaceholder[] = []
  const seenText = new Set<string>()
  const seenImages = new Set<string>()

  for (const segment of segments) {
    if (segment.type === "text_placeholder" && !seenText.has(segment.key)) {
      seenText.add(segment.key)
      text.push({
        kind: "text",
        key: segment.key,
        index: segment.index,
        raw: segment.raw,
      })
    }
    if (segment.type === "image_placeholder" && !seenImages.has(segment.key)) {
      seenImages.add(segment.key)
      images.push({
        kind: "image",
        key: segment.key,
        index: segment.index,
        raw: segment.raw,
      })
    }
  }

  const seenBoth = new Set<string>()
  for (const placeholder of [...text, ...images]) {
    const otherKind = placeholder.kind === "text" ? seenImages : seenText
    if (otherKind.has(placeholder.key) && !seenBoth.has(placeholder.key)) {
      seenBoth.add(placeholder.key)
      issues.push({
        code: "key_in_both_forms",
        key: placeholder.key,
        index: placeholder.index,
        message: `"${placeholder.key}" is used as both {{${placeholder.key}}} and @${placeholder.key}.`,
        hint: "Use one form per key.",
      })
    }
  }

  return {
    text,
    images,
    keys: [...text, ...images].map((placeholder) => placeholder.key),
    issues,
  }
}

const MODEL_TOKEN_PATTERNS = [
  /@(?:Image|Video|Audio|Element)\d+/gi,
  /\[(?:Image|Video|Audio|Element)\d+\]/gi,
  /<(?:IMAGE|VIDEO|AUDIO)_REF_\d+>/gi,
]

export function neutralizeValue(value: string): string {
  let result = value
  for (const pattern of MODEL_TOKEN_PATTERNS) {
    result = result.replace(pattern, "")
  }

  return result
    .replace(/\{\{|\}\}/g, "")
    .replace(/@/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
}

export interface PromptBindingInput {
  key: string
  type?: string
  mapsTo?: string
  slot?: number | null
}

export interface PromptBindingCapabilities {
  maxReferenceImages?: number
  referenceSyntax?: ReferenceSyntax | null
}

export interface ValidateBindingsResult {
  issues: PlaceholderIssue[]
  textKeys: string[]
  imageKeys: string[]
}

function mapsToOf(input: PromptBindingInput): string {
  return (input.mapsTo ?? "").toUpperCase()
}

function isImageInput(input: PromptBindingInput): boolean {
  return input.type?.toUpperCase() === "IMAGE" || mapsToOf(input) === "REFERENCE_IMAGE"
}

function isPromptInput(input: PromptBindingInput): boolean {
  const mapsTo = mapsToOf(input)
  return !["START_FRAME", "END_FRAME", "MODEL_PARAM"].includes(mapsTo)
}

export function validateTemplateBindings(
  template: string,
  inputs: PromptBindingInput[],
  capabilities: PromptBindingCapabilities = {},
): ValidateBindingsResult {
  const extracted = extractPlaceholders(template)
  const issues = [...extracted.issues]
  const textKeys = extracted.text.map((placeholder) => placeholder.key)
  const imageKeys = extracted.images.map((placeholder) => placeholder.key)
  const textKeySet = new Set(textKeys)
  const imageKeySet = new Set(imageKeys)

  const inputsByKey = new Map<string, PromptBindingInput>()
  for (const input of inputs) {
    if (inputsByKey.has(input.key)) {
      issues.push({
        code: "duplicate_input_key",
        key: input.key,
        message: `Input key "${input.key}" is defined more than once.`,
      })
      continue
    }
    inputsByKey.set(input.key, input)
  }

  for (const key of textKeys) {
    const input = inputsByKey.get(key)
    if (!input) {
      issues.push({
        code: "missing_input",
        key,
        message: `{{${key}}} has no corresponding input.`,
        hint: "Add an input for this key or remove the placeholder.",
      })
      continue
    }
    if (isImageInput(input)) {
      issues.push({
        code: "text_on_image_input",
        key,
        message: `{{${key}}} is a text placeholder but the input is an image.`,
        hint: `Use @${key} instead.`,
      })
    }
  }

  for (const key of imageKeys) {
    const input = inputsByKey.get(key)
    if (!input) {
      issues.push({
        code: "missing_input",
        key,
        message: `@${key} has no corresponding input.`,
        hint: "Add an input for this key or remove the placeholder.",
      })
      continue
    }
    if (!isImageInput(input)) {
      issues.push({
        code: "image_on_text_input",
        key,
        message: `@${key} is an image placeholder but the input is not an image.`,
        hint: `Use {{${key}}} instead.`,
      })
    }
  }

  const referenceInputs = inputs.filter(
    (input) => isImageInput(input) && isPromptInput(input),
  )

  if (
    capabilities.maxReferenceImages !== undefined &&
    referenceInputs.length > capabilities.maxReferenceImages
  ) {
    issues.push({
      code: "too_many_images",
      message: `This model accepts at most ${capabilities.maxReferenceImages} reference image(s); ${referenceInputs.length} are configured.`,
    })
  }

  if (imageKeys.length > 0 && !capabilities.referenceSyntax) {
    issues.push({
      code: "missing_reference_syntax",
      message: "This model does not document a prompt token for reference images.",
      hint: "Use only text placeholders for this model.",
    })
  }

  for (const input of inputs) {
    if (!isPromptInput(input)) continue

    if (!textKeySet.has(input.key) && !imageKeySet.has(input.key)) {
      issues.push({
        code: "unused_input",
        key: input.key,
        message: `Input "${input.key}" is not referenced in the prompt template.`,
        hint: isImageInput(input)
          ? `Add @${input.key} to the prompt.`
          : `Add {{${input.key}}} to the prompt.`,
      })
      continue
    }

    if (
      isImageInput(input) &&
      capabilities.referenceSyntax?.requiresMention &&
      !imageKeySet.has(input.key)
    ) {
      issues.push({
        code: "missing_reference_mention",
        key: input.key,
        message: `Image input "${input.key}" must be mentioned in the prompt as @${input.key}.`,
      })
    }
  }

  return { issues, textKeys, imageKeys }
}

export interface CompilePromptInput {
  template: string
  values?: Record<string, unknown>
  inputs: PromptBindingInput[]
  capabilities?: PromptBindingCapabilities
}

export interface CompilePromptResult {
  prompt: string
  issues: PlaceholderIssue[]
  usedKeys: string[]
  unusedKeys: string[]
}

function uniqueIssues(issues: PlaceholderIssue[]): PlaceholderIssue[] {
  const seen = new Set<string>()
  return issues.filter((issue) => {
    const identity = `${issue.code}:${issue.key ?? ""}`
    if (seen.has(identity)) return false
    seen.add(identity)
    return true
  })
}

export function compilePrompt({
  template,
  values = {},
  inputs,
  capabilities = {},
}: CompilePromptInput): CompilePromptResult {
  const { segments } = scanTemplate(template)
  const bindings = validateTemplateBindings(template, inputs, capabilities)
  const issues: PlaceholderIssue[] = [...bindings.issues]
  const usedKeys = new Set<string>()
  const inputsByKey = new Map<string, PromptBindingInput>(
    inputs.map((input) => [input.key, input]),
  )
  const referenceInputs = inputs.filter(
    (input) => isImageInput(input) && isPromptInput(input),
  )
  const referenceOrder = new Map<string, number>(
    referenceInputs.map((input, index) => [input.key, index]),
  )

  let prompt = ""

  for (const segment of segments) {
    if (segment.type === "text") {
      prompt += segment.value
      continue
    }

    const input = inputsByKey.get(segment.key)

    if (segment.type === "text_placeholder") {
      if (!input) {
        prompt += segment.raw
        continue
      }
      if (isImageInput(input)) {
        prompt += segment.raw
        continue
      }
      usedKeys.add(input.key)
      const value = values[input.key]
      if (value === undefined || value === null) {
        issues.push({
          code: "missing_value",
          key: input.key,
          message: `No value supplied for {{${input.key}}}.`,
        })
        prompt += `[${input.key}]`
        continue
      }
      prompt += neutralizeValue(String(value))
      continue
    }

    if (!input) {
      prompt += segment.raw
      continue
    }
    if (!isImageInput(input)) {
      prompt += segment.raw
      continue
    }

    usedKeys.add(input.key)
    const syntax = capabilities.referenceSyntax
    if (!syntax) {
      prompt += segment.raw
      continue
    }

    const slot = input.slot ?? referenceOrder.get(input.key) ?? 0
    prompt += syntax.token.replace("{n}", String(syntax.startIndex + slot))
  }

  const unusedKeys = inputs
    .filter((input) => isPromptInput(input) && !usedKeys.has(input.key))
    .map((input) => input.key)

  return {
    prompt,
    issues: uniqueIssues(issues),
    usedKeys: [...usedKeys],
    unusedKeys,
  }
}
