"use client"

import { useEffect, useState } from "react"
import type {
  AdminTemplate,
  AdminTemplateVersion,
  AdminGeneration,
  TemplateMapsToKind,
  TemplateInputType,
} from "@repo/shared"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Loader2, Play, RefreshCw, Video } from "lucide-react"

type TemplateInputField = {
  key: string
  type: TemplateInputType
  label: string
  helpText?: string | null
  required: boolean
  mapsTo: TemplateMapsToKind
  slot?: number | null
  promptHint?: string | null
  config?: any
}

type GenerationFormProps = {
  template: AdminTemplate
  onClose?: () => void
}

function isImageInput(field: TemplateInputField) {
  return field.type === "IMAGE" || field.mapsTo === "REFERENCE_IMAGE"
}

function isPromptTextInput(field: TemplateInputField) {
  return field.mapsTo === "PROMPT_TEXT"
}

function mapsToLabel(mapsTo: TemplateMapsToKind) {
  const labels: Record<string, string> = {
    PROMPT_TEXT: "Prompt Text",
    REFERENCE_IMAGE: "Reference Image",
    START_FRAME: "Start Frame",
    END_FRAME: "End Frame",
    MODEL_PARAM: "Model Parameter",
  }
  return labels[mapsTo] ?? mapsTo
}

export function GenerationForm({ template, onClose }: GenerationFormProps) {
  const version = template.activeVersion
  const fields: TemplateInputField[] = (version?.inputs ?? []).map((input: any) => ({
    key: input.key,
    type: input.type as TemplateInputType,
    label: input.label,
    helpText: input.helpText,
    required: input.required,
    mapsTo: input.mapsTo as TemplateMapsToKind,
    slot: input.slot,
    promptHint: input.promptHint,
    config: input.config,
  }))

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPolling, setIsPolling] = useState(false)
  const [generation, setGeneration] = useState<AdminGeneration | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [formValues, setFormValues] = useState<Record<string, any>>({})

  const creditCost = version?.creditCost ?? 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    try {
      setIsSubmitting(true)

      const created = await api.generations.create({
        templateId: template.id,
        inputValues: formValues,
      })

      setGeneration(created as AdminGeneration)
      setIsPolling(true)
    } catch (err: any) {
      setError(
        err?.message ||
          err?.status?.toString() ||
          "Failed to start generation",
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  useEffect(() => {
    if (!isPolling || !generation?.id) return

    let cancelled = false
    let attempts = 0
    const maxAttempts = 120

    const poll = async () => {
      if (cancelled || attempts >= maxAttempts) {
        setIsPolling(false)
        return
      }

      attempts += 1

      try {
        const updated = await api.generations.getById(generation.id)
        setGeneration(updated as AdminGeneration)

        const status = (updated as AdminGeneration).status?.toUpperCase()
        if (status === "COMPLETED" || status === "FAILED" || status === "CANCELLED") {
          setIsPolling(false)
        } else {
          setTimeout(poll, 3000)
        }
      } catch {
        setTimeout(poll, 3000)
      }
    }

    poll()

    return () => {
      cancelled = true
    }
  }, [isPolling, generation?.id])

  const isCompleted =
    generation?.status?.toUpperCase() === "COMPLETED"
  const isFailed =
    generation?.status?.toUpperCase() === "FAILED" ||
    generation?.status?.toUpperCase() === "CANCELLED"

  const handleRetry = () => {
    setError(null)
    setGeneration(null)
    setIsPolling(false)
  }

  if (!version) {
    return (
      <div className="rounded-xl border border-line bg-surface p-6">
        <p className="text-muted">Template version not available.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
          Create Video
        </span>
        <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
          {version.name}
        </h2>
        <p className="text-sm text-muted">
          {version.description ?? "Generate a video from this template."}
        </p>
      </div>

      <div className="rounded-xl border border-line bg-surface p-4">
        <div className="flex items-center justify-between mb-4">
          <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
            Credits
          </span>
          <span className="font-display text-sm font-bold text-foreground">
            {creditCost} cr
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {fields.map((field) => {
            const isImg = isImageInput(field)
            const isText = isPromptTextInput(field)
            const value = formValues[field.key]

            return (
              <div
                key={field.key}
                className="space-y-2"
              >
                <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                  {field.label}
                  {field.mapsTo && (
                    <span className="ml-auto px-2 py-0.5 rounded border border-line-strong text-[10px] font-mono uppercase text-faint">
                      {mapsToLabel(field.mapsTo)}
                    </span>
                  )}
                </label>
                {field.helpText && (
                  <p className="text-[10px] text-muted">{field.helpText}</p>
                )}

                {isImg ? (
                  <div className="flex items-center gap-3">
                    <span className="text-muted">🖼️</span>
                    <input
                      type="text"
                      placeholder="Paste image URL or asset path"
                      value={value ?? ""}
                      onChange={(e) =>
                        setFormValues({ ...formValues, [field.key]: e.target.value })
                      }
                      className="flex-1 rounded-full border border-line-strong bg-surface py-2 pl-4 pr-4 text-sm text-foreground outline-none transition-colors focus:border-accent/60 placeholder:text-faint"
                    />
                  </div>
                ) : isText ? (
                  <div className="relative">
                    <input
                      type="text"
                      placeholder={field.promptHint ?? "Enter prompt text"}
                      value={value ?? ""}
                      onChange={(e) =>
                        setFormValues({ ...formValues, [field.key]: e.target.value })
                      }
                      className="w-full rounded-full border border-line-strong bg-surface py-2 pl-4 pr-4 text-sm text-foreground outline-none transition-colors focus:border-accent/60 placeholder:text-faint"
                    />
                  </div>
                ) : field.type === "SELECT" ? (
                  <select
                    value={value ?? ""}
                    onChange={(e) =>
                      setFormValues({ ...formValues, [field.key]: e.target.value })
                    }
                    className="w-full rounded-full border border-line-strong bg-surface py-2 pl-4 pr-4 text-sm text-foreground outline-none transition-colors focus:border-accent/60"
                  >
                    <option value="">Select an option</option>
                    {(field.config?.options ?? []).map((opt: string) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                ) : field.type === "NUMBER" ? (
                  <input
                    type="number"
                    value={value ?? ""}
                    onChange={(e) =>
                      setFormValues({ ...formValues, [field.key]: e.target.value })
                    }
                    className="w-full rounded-full border border-line-strong bg-surface py-2 pl-4 pr-4 text-sm text-foreground outline-none transition-colors focus:border-accent/60"
                  />
                ) : field.type === "TOGGLE" ? (
                  <label className="flex items-center gap-3 text-sm text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={value === true || value === "true"}
                      onChange={(e) =>
                        setFormValues({ ...formValues, [field.key]: e.target.checked })
                      }
                      className="rounded border-border-strong bg-surface text-accent focus:ring-accent"
                    />
                    <span>Enabled</span>
                  </label>
                ) : (
                  <input
                    type="text"
                    value={value ?? ""}
                    onChange={(e) =>
                      setFormValues({ ...formValues, [field.key]: e.target.value })
                    }
                    className="w-full rounded-full border border-line-strong bg-surface py-2 pl-4 pr-4 text-sm text-foreground outline-none transition-colors focus:border-accent/60"
                  />
                )}
              </div>
            )
          })}

          {error && (
            <div className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-400">
              {error}
            </div>
          )}

          <Button
            type="submit"
            disabled={isSubmitting || isPolling || creditCost > 0}
            className="w-full bg-accent hover:bg-accent-dim disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : isPolling ? (
              <RefreshCw className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            {isSubmitting || isPolling ? "Processing…" : "Generate Video"}
          </Button>
        </form>
      </div>

      {generation && (
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
              Status
            </span>
            <span className="font-mono text-xs font-medium">
              {generation.status?.toLowerCase().replace(/_/g, " ")}
            </span>
          </div>

          {isCompleted && generation.outputAssetId && (
            <div className="flex items-center gap-3">
              <Video className="h-4 w-4 text-accent" />
              <span className="text-sm text-foreground">Generation completed</span>
            </div>
          )}

          {isFailed && (
            <div className="flex items-center gap-3">
              <RefreshCw className="h-4 w-4 text-red-400" />
              <button
                onClick={handleRetry}
                className="text-xs font-medium text-accent hover:underline"
              >
                Try again
              </button>
            </div>
          )}

          {generation.failureReason && (
            <p className="mt-2 text-xs text-red-400">{generation.failureReason}</p>
          )}
        </div>
      )}
    </div>
  )
}
