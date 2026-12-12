"use client"

import { Button } from "@/components/ui/button"
import { ApiError, api } from "@/lib/api"
import { downloadVideo, videoFileName } from "@/lib/download-video"
import {
  applyGenerationDefaults,
  buildGenerationDefaults,
  generationInputDefaultValue,
  generationInputMaxLength,
  generationInputPlaceholder,
  generationSelectOptions,
} from "@/lib/generation-form"
import {
  resolveReferenceImageLimits,
  type AdminGeneration,
  type AdminTemplate,
  type ModelCapabilities,
  type PricingPreviewResponse,
  type TemplateInputType,
  type TemplateMapsToKind
} from "@repo/shared"
import {
  Download,
  Image as ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Text as TextIcon,
  Video,
} from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { GenerationVideoModal } from "./GenerationVideoModal"
import { ImageUpload } from "./ImageUpload"

type TemplateInputField = {
  key: string
  type: TemplateInputType
  label: string
  helpText?: string | null
  required: boolean
  mapsTo: TemplateMapsToKind
  slot?: number | null
  config?: unknown
}

type GenerationFormProps = {
  template: AdminTemplate
  variant?: "page" | "modal"
  onClose?: () => void
}

function isImageInput(field: TemplateInputField) {
  const mapsTo = field.mapsTo?.toUpperCase()
  return (
    field.type?.toUpperCase() === "IMAGE" ||
    mapsTo === "REFERENCE_IMAGE" ||
    mapsTo === "START_FRAME" ||
    mapsTo === "END_FRAME" ||
    mapsTo === "MODEL_PARAM"
  )
}

function isPromptTextInput(field: TemplateInputField) {
  const mapsTo = field.mapsTo?.toUpperCase()
  return mapsTo === "PROMPT_TEXT" && field.type?.toUpperCase() !== "IMAGE"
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

function getGenerationErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.issues.length > 0) {
      return error.issues.map((issue) => issue.message).join(" ")
    }
    return error.message
  }
  if (error instanceof Error) {
    return error.message
  }
  return "Failed to start generation"
}

export function GenerationForm({ template, variant = "page" }: GenerationFormProps) {
  const isModal = variant === "modal"

  const version = template.activeVersion
  const capabilities = (version?.capabilities ?? null) as ModelCapabilities | null
  const hasReferenceVideo = Boolean(
    capabilities?.sourceVideoField && version?.previewAssetId,
  )
  const referenceImageLimits = resolveReferenceImageLimits(capabilities)
  const fields: TemplateInputField[] = (version?.inputs ?? []).map((input) => ({
    key: input.key,
    type: input.type as TemplateInputType,
    label: input.label,
    helpText: input.helpText,
    required: input.required,
    mapsTo: input.mapsTo as TemplateMapsToKind,
    slot: input.slot,
    config: input.config,
  }))

  const promptFields = fields.filter(
    (f) => isPromptTextInput(f) && !isImageInput(f),
  )
  const selectFields = promptFields.filter((f) => f.type === "SELECT")
  const imageFields = fields.filter((f) => isImageInput(f))
  const versionId = version?.id ?? null
  const versionInputs = version?.inputs

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPolling, setIsPolling] = useState(false)
  const [generation, setGeneration] = useState<AdminGeneration | null>(null)
  const [videoModalOpen, setVideoModalOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formValues, setFormValues] = useState<Record<string, string | null>>(
    () => buildGenerationDefaults(versionInputs ?? []),
  )
  const formVersionIdRef = useRef(versionId)

  useEffect(() => {
    if (!versionId) return

    const isNewVersion = formVersionIdRef.current !== versionId
    formVersionIdRef.current = versionId
    const defaults = buildGenerationDefaults(versionInputs ?? [])

    setFormValues((current) =>
      applyGenerationDefaults(current, defaults, isNewVersion),
    )
  }, [versionId, versionInputs])

  const [balance, setBalance] = useState<number | null>(null)
  const [pricing, setPricing] = useState<PricingPreviewResponse | null>(null)
  const [pricingLoading, setPricingLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    api.credits
      .getBalance()
      .then((result) => {
        if (!cancelled) setBalance(result.balance)
      })
      .catch(() => {
        if (!cancelled) setBalance(null)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    const fetchPricing = async () => {
      const version = template.activeVersion
      if (!version) {
        setPricing(null)
        return
      }

      setPricingLoading(true)
      try {
        const result = await api.templates.pricingPreview({
          modelId: version.modelId,
          accessLevel: template.accessLevel ?? "FREE",
          settings: Object.fromEntries(
            Object.entries({
              duration: version.durationSec,
              resolution: version.resolution ?? undefined,
              audio: undefined,
              aspectRatio: version.aspectRatio ?? undefined,
              hasReferenceVideo,
              referenceVideoDurationSec:
                hasReferenceVideo && version.referenceVideoDurationSec
                  ? version.referenceVideoDurationSec
                  : undefined,
            }).filter(([, v]) => v !== undefined)
          ),
        })
        if (!cancelled) {
          setPricing(result)
        }
      } catch (err) {
        if (!cancelled) {
          setPricing(null)
        }
      } finally {
        if (!cancelled) setPricingLoading(false)
      }
    }

    void fetchPricing()
    return () => {
      cancelled = true
    }
  }, [
    template.id,
    version?.id,
    version?.modelId,
    template.accessLevel,
    version?.durationSec,
    version?.resolution,
    version?.aspectRatio,
    version?.previewAssetId,
    version?.referenceVideoDurationSec,
    capabilities?.sourceVideoField,
    hasReferenceVideo,
  ])

  const creditCost = pricing?.creditsPerGeneration ?? version?.creditCost ?? 0

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const missingSelect = selectFields.find(
      (field) =>
        field.required &&
        String(formValues[field.key] ?? "").trim().length === 0,
    )
    if (missingSelect) {
      setError(`Choose a value for ${missingSelect.label}.`)
      return
    }

    try {
      setIsSubmitting(true)

      const created = await api.generations.create({
        templateId: template.id,
        inputValues: formValues,
      })

      setGeneration(created as AdminGeneration)
      setVideoModalOpen(false)
      setIsPolling(true)
    } catch (err: unknown) {
      setError(getGenerationErrorMessage(err))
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
    setVideoModalOpen(false)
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
    <div
      className={
        isModal
          ? "flex min-h-full flex-col gap-3 lg:h-full"
          : "flex flex-col gap-4"
      }
    >
      {error && (
        <div className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {!isModal && (
        <div className="flex flex-col gap-2 border-b border-line pb-4">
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
      )}

      {/* Main grid: Left = inputs, Right = actions + status */}
      <div
        className={
          isModal
            ? "grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]"
            : "grid grid-cols-1 gap-6 lg:grid-cols-3"
        }
      >
        {/* Left Column: Text Inputs */}
        <div
          className={
            isModal
              ? "flex min-h-0 flex-col gap-3 lg:overflow-y-auto lg:pr-1"
              : "flex min-w-0 flex-col gap-4 lg:col-span-2"
          }
        >
          <div className={`rounded-xl border border-line bg-surface ${isModal ? "p-3" : "p-4"}`}>
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-line/50 bg-surface-2/30 px-3 py-2">
              <TextIcon className="h-4 w-4 text-accent" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-accent">
                Text Prompts
              </span>
            </div>

            {promptFields.length > 0 ? (
              <div className="grid gap-6 sm:grid-cols-2">
                {promptFields.map((field) => {
                  const value = formValues[field.key]
                  const fieldId = `generation-input-${field.key}`
                  const helpId = `${fieldId}-help`
                  const defaultValue = generationInputDefaultValue(field)
                  const placeholder =
                    generationInputPlaceholder(field) ?? "Enter prompt text"

                  return (
                    <div key={field.key} className="space-y-2">
                      <label
                        htmlFor={fieldId}
                        className="flex items-center gap-2 text-sm font-medium text-foreground"
                      >
                        {field.label}
                        {field.required && <span className="ml-auto text-xs text-accent">Required</span>}
                      </label>
                      {field.helpText && (
                        <p id={helpId} className="text-[10px] text-muted">
                          {field.helpText}
                        </p>
                      )}
                      {field.type === "SELECT" ? (
                        <select
                          id={fieldId}
                          value={value ?? ""}
                          required={field.required}
                          aria-describedby={field.helpText ? helpId : undefined}
                          onChange={(e) =>
                            setFormValues((current) => ({
                              ...current,
                              [field.key]: e.target.value,
                            }))
                          }
                          className="w-full rounded-full border border-line-strong bg-surface py-2 pl-4 pr-4 text-sm text-foreground outline-none transition-colors focus:border-accent/60"
                        >
                          <option value="" disabled={field.required}>
                            {field.required ? "Choose..." : "None"}
                          </option>
                          {generationSelectOptions(field).map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={fieldId}
                          type="text"
                          placeholder={placeholder}
                          value={value ?? ""}
                          maxLength={generationInputMaxLength(field)}
                          aria-describedby={field.helpText ? helpId : undefined}
                          onChange={(e) =>
                            setFormValues((current) => ({
                              ...current,
                              [field.key]: e.target.value,
                            }))
                          }
                          className="w-full rounded-full border border-line-strong bg-surface py-2 pl-4 pr-4 text-sm text-foreground outline-none transition-colors focus:border-accent/60 placeholder:text-faint"
                        />
                      )}
                      {defaultValue !== undefined && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] text-faint">
                            Example text, edit it before generating.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFormValues((current) => ({
                                ...current,
                                [field.key]: defaultValue,
                              }))
                              setError(null)
                            }}
                            className="text-[10px] font-medium text-accent transition-colors hover:underline"
                          >
                            Reset to example
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className={`flex items-center justify-center text-sm text-muted ${isModal ? "py-4" : "py-8"}`}>
                No text inputs configured for this template
              </div>
            )}
          </div>

          <div className={`rounded-xl border border-line bg-surface ${isModal ? "p-3" : "p-4"}`}>
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-line/50 bg-surface-2/30 px-3 py-2">
              <ImageIcon className="h-4 w-4 text-accent" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-accent">
                Reference Images
              </span>
            </div>

            {imageFields.length > 0 ? (
              <div className={isModal ? "grid gap-3 sm:grid-cols-2" : "space-y-3"}>
                {imageFields.map((field) => {
                  const value = formValues[field.key]
                  const fieldId = `generation-image-${field.key}`
                  const helpId = `${fieldId}-help`

                  return (
                    <div key={field.key} className="space-y-2">
                      {field.helpText && (
                        <p id={helpId} className="text-[10px] text-muted">
                          {field.helpText}
                        </p>
                      )}
                      <ImageUpload
                        value={value ?? null}
                        onChange={(val) =>
                          setFormValues((current) => ({
                            ...current,
                            [field.key]: val,
                          }))
                        }
                        label={field.label}
                        modelId={version?.modelId}
                        limits={referenceImageLimits}
                        id={fieldId}
                        describedBy={field.helpText ? helpId : undefined}
                      />
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className={`flex items-center justify-center text-sm text-muted ${isModal ? "py-4" : "py-8"}`}>
                No reference images configured for this template
              </div>
            )}
          </div>


        </div>

        {/* Right Column: Actions & Status */}
        <div
          className={
            isModal
              ? "flex min-h-0 flex-col gap-3 lg:h-full"
              : `flex flex-col gap-4 ${
                  generation ? "" : "lg:sticky lg:top-6 lg:self-start"
                }`
          }
        >
          {/* Credit info */}
          <div className={`rounded-xl border border-line bg-surface ${isModal ? "p-3" : "p-4"}`}>
            <div className="flex items-center justify-between mb-4">
              <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
                Pricing
              </span>
              {pricingLoading ? (
                <span className="text-xs text-faint animate-pulse">Calculating…</span>
              ) : (
                <span className="text-xs font-medium text-accent">
                  {pricing?.status === "CONFIGURED"
                    ? "Configured"
                    : "Not Configured"}
                </span>
              )}
            </div>

            {pricingLoading ? (
              <div className="h-8 flex items-center justify-center text-xs text-muted">
                Calculating cost…
              </div>
            ) : pricing?.status === "CONFIGURED" ? (
              <div className="space-y-2">
                {/* <div className="flex justify-between text-sm">
                  <span className="text-muted">Provider Cost</span>
                  <span className="text-foreground font-medium">
                    {((version?.estimatedProviderCostMicros ?? 0) / 1_000_000).toFixed(2)}$
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted">Markup</span>
                  <span className="text-foreground font-medium">
                    {pricing.markupPercent}%
                  </span>
                </div> */}
                <div className="flex justify-between text-sm">
                  <span className="text-muted">Customer Price</span>
                  <span className="text-foreground font-medium">
                    {((version?.customerCostMicros ?? 0) / 1_000_000).toFixed(2)}$
                  </span>
                </div>
                <div className="flex justify-between text-sm text-accent">
                  <span className="font-medium">Credits Required</span>
                  <span className="font-bold">
                    {version.creditCost} cr
                  </span>
                </div>
                <div className="text-xs text-muted">
                  Conversion: {pricing.creditConversion} credits = $1
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center py-8 text-xs text-muted text-center">
                Pricing not configured for this template
              </div>
            )}
          </div>

          {pricing?.status === "CONFIGURED" &&
            balance !== null &&
            balance < creditCost && (
              <p className="text-xs text-red-400 mt-1 text-center">
                Insufficient credits ({balance} available, {creditCost} required)
              </p>
            )}

            <Button
              type="button"
              title="Generate video"
              disabled={
                isSubmitting ||
                isPolling ||
                (creditCost > 0 && balance !== null && balance < creditCost)
              }
              className="group w-full bg-accent hover:bg-accent-dim disabled:opacity-50"
              onClick={handleSubmit}
            >
              {isSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : isPolling ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span className="group-hover:underline">
                {isSubmitting || isPolling ? "Processing…" : "Generate Video"}
              </span>
            </Button>
            {/* Generation status & result */}
            <div
              className={`rounded-xl border border-line bg-surface ${
                isModal ? "min-h-0 flex-1 overflow-y-auto p-3" : "p-4"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-wider text-faint">
                  Status
                </span>
                {generation && (
                  <span className="font-mono text-xs font-medium">
                    {generation.status?.toLowerCase().replace(/_/g, " ")}
                  </span>
                )}
              </div>

              {generation ? (
                <div className="space-y-4">
                  {isCompleted && generation.outputAssetId && (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-3 text-accent">
                        <Video className="h-4 w-4" />
                        <span className="text-sm font-medium text-foreground">
                          Video Ready
                        </span>
                      </div>
                      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-line bg-surface-2">
                        <video
                          className="h-full w-full object-contain"
                          autoPlay
                          loop
                          muted
                          playsInline
                          poster={template.activeVersion?.posterUrl || undefined}
                        >
                          {generation.outputUrl ? (
                            <source src={generation.outputUrl} type="video/mp4" />
                          ) : null}
                          Your browser does not support the video tag.
                        </video>
                        {generation.outputUrl && (
                          <button
                            type="button"
                            title="Play video"
                            aria-label="Play video"
                            onClick={() => setVideoModalOpen(true)}
                            className="group absolute inset-0 flex items-center justify-center bg-black/30 transition-colors hover:bg-black/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/40 bg-black/60 text-white transition-colors group-hover:border-accent group-hover:text-accent">
                              <Play className="h-5 w-5 fill-current" />
                            </span>
                            <span className="pointer-events-none absolute bottom-3 rounded-full bg-black/60 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-white/80 opacity-0 transition-opacity group-hover:opacity-100">
                              Play full video
                            </span>
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Button
                          type="button"
                          title="Play video"
                          variant="outline"
                          disabled={!generation.outputUrl}
                          className="group w-full hover:border-accent/50 hover:text-accent"
                          onClick={() => setVideoModalOpen(true)}
                        >
                          <Play className="h-4 w-4" />
                          <span className="group-hover:underline">Play</span>
                        </Button>
                        <Button
                          type="button"
                          title="Download video"
                          variant="outline"
                          disabled={!generation.outputUrl}
                          className="group w-full hover:border-accent/50 hover:text-accent"
                          onClick={() => {
                            if (generation.outputUrl) {
                              void downloadVideo(
                                generation.outputUrl,
                                videoFileName(generation),
                              )
                            }
                          }}
                        >
                          <Download className="h-4 w-4" />
                          <span className="group-hover:underline">Download</span>
                        </Button>
                      </div>
                      <Button
                        type="button"
                        title="Generate another video"
                        variant="outline"
                        className="group w-full hover:border-accent/50 hover:text-accent"
                        onClick={() => {
                          setGeneration(null)
                          setVideoModalOpen(false)
                          setIsPolling(false)
                        }}
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span className="group-hover:underline">
                          Generate Another
                        </span>
                      </Button>
                    </div>
                  )}

                  {isFailed && (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center gap-3 text-red-400">
                        <RefreshCw className="h-4 w-4" />
                        <span className="text-sm font-medium text-red-400">
                          Generation Failed
                        </span>
                      </div>
                      {generation.failureReason && (
                        <p className="text-xs text-red-400">{generation.failureReason}</p>
                      )}
                      <Button
                        type="button"
                        title="Try generating again"
                        variant="outline"
                        className="group w-full hover:border-accent/50 hover:text-accent"
                        onClick={handleRetry}
                      >
                        <RotateCcw className="h-4 w-4" />
                        <span className="group-hover:underline">Try Again</span>
                      </Button>
                    </div>
                  )}

                  {generation.status && !isCompleted && !isFailed && (
                    <div className="flex items-center gap-3 text-cyan">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span className="text-sm font-medium text-cyan">
                        Processing Video…
                      </span>
                    </div>
                  )}

                  {!generation && (
                    <div className={`flex flex-col items-center justify-center text-muted ${isModal ? "py-6" : "py-12"}`}>
                      <Play className="h-8 w-8 text-muted/50" />
                      <p className="text-xs mt-2">Fill inputs above and click Generate to start rendering</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className={`flex flex-col items-center justify-center text-muted ${isModal ? "py-6" : "py-12"}`}>
                  <Play className="h-8 w-8 text-muted/50" />
                  <p className="text-xs mt-2">Configure inputs above and click Generate to start rendering</p>
                </div>
              )}
            </div>
          </div>

        </div>

      <GenerationVideoModal
        generation={generation}
        open={videoModalOpen}
        onClose={() => setVideoModalOpen(false)}
        posterUrl={template.activeVersion?.posterUrl}
      />
    </div>
  )
}
