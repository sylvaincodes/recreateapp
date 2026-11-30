export type TemplateStep = 1 | 2 | 3 | 4

export interface FormIssueSummary {
  path: string
  message: string
  step: TemplateStep
}

const STEP_FIELDS: Array<{ step: TemplateStep; fields: string[] }> = [
  {
    step: 1,
    fields: [
      "name",
      "slug",
      "description",
      "categoryId",
      "previewAssetId",
      "posterAssetId",
      "referenceVideoDurationSec",
    ],
  },
  {
    step: 2,
    fields: [
      "modelId",
      "aspectRatio",
      "durationSeconds",
      "resolution",
      "creditTier",
    ],
  },
  {
    step: 3,
    fields: ["promptTemplate", "negativePrompt", "inputs"],
  },
  { step: 4, fields: [] },
]

export const STEP_LABELS: Record<TemplateStep, string> = {
  1: "Template info & media",
  2: "Model & generation",
  3: "Prompt & inputs",
  4: "Preview",
}

export function stepForField(path: string): TemplateStep {
  const root = path.split(".")[0]
  const match = STEP_FIELDS.find((entry) => entry.fields.includes(root))
  return match?.step ?? 3
}

export function flattenFieldErrors(
  value: unknown,
  prefix = "",
): Array<{ path: string; message: string }> {
  if (!value || typeof value !== "object") return []

  const record = value as Record<string, unknown>
  if (typeof record.message === "string") {
    return [{ path: prefix, message: record.message }]
  }

  const issues: Array<{ path: string; message: string }> = []
  for (const [key, child] of Object.entries(record)) {
    if (key === "ref" || key === "type" || key === "types") continue
    const path = prefix ? `${prefix}.${key}` : key
    issues.push(...flattenFieldErrors(child, path))
  }
  return issues
}

export function summarizeIssues(
  issues: Array<{ path: string; message: string }>,
): FormIssueSummary[] {
  return issues.map((issue) => ({
    ...issue,
    step: stepForField(issue.path),
  }))
}

export function groupIssuesByStep(
  issues: FormIssueSummary[],
): Array<{ step: TemplateStep; issues: FormIssueSummary[] }> {
  const steps: TemplateStep[] = [1, 2, 3, 4]
  return steps
    .map((step) => ({
      step,
      issues: issues.filter((issue) => issue.step === step),
    }))
    .filter((group) => group.issues.length > 0)
}

export function fieldPathForServerIssue(
  path: string,
  inputs: Array<{ key: string }>,
): string {
  if (!path) return "promptTemplate"
  if (!path.startsWith("inputs")) return path

  const key = path.split(".")[1]
  const index = inputs.findIndex((input) => input.key === key)
  return index >= 0 ? `inputs.${index}.key` : "promptTemplate"
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  )
}
