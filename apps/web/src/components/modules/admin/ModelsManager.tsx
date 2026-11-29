"use client"

import { useCallback, useEffect, useState, type FormEvent } from "react"
import { Pencil, Plus, RefreshCw, X, Trash2, Clock } from "lucide-react"
import {
  PROVIDER_KEYS,
  providerLabel,
  referenceImageLimitsSchema,
  type CreatePriceInput,
  type CreateProviderModelInput,
  type ModelCapabilities,
  type ModelPrice,
  type ModelPricingType,
  type ModelBillingBasis,
  type ProviderKey,
  type ProviderModel,
  type TemplateMode,
  type UpdatePriceInput,
} from "@repo/shared"
import { Pagination } from "@/components/ui"
import { ApiError, api } from "@/lib/api"
import { useCursorPagination } from "@/lib/use-cursor-pagination"
import { normalizeProviderKey } from "./provider-key"
import { useId, useRef } from "react"
import { createPortal } from "react-dom"

interface ModelFormState {
  displayName: string
  modelId: string
  providerKey: string
  mode: TemplateMode
  isActive: boolean
  promptField: string
  sourceVideoField: string
  sourceVideoIsArray: boolean
  negativePromptField: string
  aspectRatioField: string
  durationField: string
  durationValueType: "number" | "string"
  resolutionField: string
  aspectRatios: string
  durations: string
  resolutions: string
  referenceImagesField: string
  referenceImagesIsArray: boolean
  maxReferenceImages: string
  referenceImageLimits: string
  referenceSyntax: string
  extraParams: string
  docsUrl: string
  notes: string
}

interface PriceFormState {
  pricingType: ModelPricingType
  billingBasis: ModelBillingBasis
  resolution: string
  audio: boolean
  priceUsd: string
  pricingConfig: string
  variantKey: string
  effectiveFrom: string
  effectiveTo: string
}

const EMPTY_PRICE_FORM: PriceFormState = {
  pricingType: "PER_SECOND",
  billingBasis: "OUTPUT",
  resolution: "",
  audio: false,
  priceUsd: "",
  pricingConfig: "",
  variantKey: "default",
  effectiveFrom: "",
  effectiveTo: "",
}

const MICROS_PER_USD = 1_000_000

function usdToMicros(usd: string): number {
  return Math.round(parseFloat(usd) * MICROS_PER_USD)
}

function microsToUsd(micros: number): string {
  return (micros / MICROS_PER_USD).toFixed(4)
}

function formatUsd(micros: number): string {
  return `$${(micros / MICROS_PER_USD).toFixed(4)}`
}

const EMPTY_FORM: ModelFormState = {
  displayName: "",
  modelId: "",
  providerKey: "FAL",
  mode: "VIDEO_TO_VIDEO",
  isActive: true,
  promptField: "prompt",
  sourceVideoField: "video_url",
  sourceVideoIsArray: false,
  negativePromptField: "",
  aspectRatioField: "",
  durationField: "",
  durationValueType: "number",
  resolutionField: "",
  aspectRatios: "",
  durations: "",
  resolutions: "",
  referenceImagesField: "",
  referenceImagesIsArray: false,
  maxReferenceImages: "0",
  referenceImageLimits: "",
  referenceSyntax: "",
  extraParams: "",
  docsUrl: "",
  notes: "",
}

const MODES: TemplateMode[] = [
  "VIDEO_TO_VIDEO",
  "REFERENCE_TO_VIDEO",
  "IMAGE_TO_VIDEO",
  "TEXT_TO_VIDEO",
]

function splitList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
}

function capabilitiesOf(model: ProviderModel): Partial<ModelCapabilities> {
  return (model.capabilities ?? {}) as Partial<ModelCapabilities>
}

function toFormState(model: ProviderModel): ModelFormState {
  const capabilities = capabilitiesOf(model)
  return {
    displayName: model.displayName,
    modelId: model.modelId,
    providerKey: model.providerKey,
    mode: capabilities.mode ?? "VIDEO_TO_VIDEO",
    isActive: model.isActive,
    promptField: capabilities.promptField ?? "prompt",
    sourceVideoField: capabilities.sourceVideoField ?? "",
    sourceVideoIsArray: capabilities.sourceVideoIsArray ?? false,
    negativePromptField: capabilities.negativePromptField ?? "",
    aspectRatioField: capabilities.aspectRatioField ?? "",
    durationField: capabilities.durationField ?? "",
    durationValueType: capabilities.durationValueType ?? "number",
    resolutionField: capabilities.resolutionField ?? "",
    aspectRatios: (capabilities.aspectRatios ?? []).join(", "),
    durations: (capabilities.durations ?? []).join(", "),
    resolutions: (capabilities.resolutions ?? []).join(", "),
    referenceImagesField: capabilities.referenceImagesField ?? "",
    referenceImagesIsArray: capabilities.referenceImagesIsArray ?? false,
    maxReferenceImages: String(capabilities.maxReferenceImages ?? 0),
    referenceImageLimits: capabilities.referenceImageLimits
      ? JSON.stringify(capabilities.referenceImageLimits, null, 2)
      : "",
    referenceSyntax: capabilities.referenceSyntax
      ? JSON.stringify(capabilities.referenceSyntax, null, 2)
      : "",
    extraParams: capabilities.extraParams
      ? JSON.stringify(capabilities.extraParams, null, 2)
      : "",
    docsUrl: capabilities.docsUrl ?? "",
    notes: capabilities.notes ?? "",
  }
}

export function ModelsManager() {
  const [providerFilter, setProviderFilter] = useState<ProviderKey | "ALL">(
    "ALL",
  )
  const fetchModels = useCallback(
    ({ cursor, limit }: { cursor?: string; limit: number }) =>
      api.admin.models.getPage({
        cursor,
        limit,
        ...(providerFilter === "ALL" ? {} : { provider: providerFilter }),
      }),
    [providerFilter],
  )
  const models = useCursorPagination<ProviderModel>({
    fetchPage: fetchModels,
    pageSize: 10,
    queryKey: providerFilter,
  })

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<ModelFormState>(EMPTY_FORM)

  // Pricing state
  const [prices, setPrices] = useState<ModelPrice[]>([])
  const [pricesLoading, setPricesLoading] = useState(false)
  const [priceSaving, setPriceSaving] = useState(false)
  const [priceError, setPriceError] = useState<string | null>(null)
  const [priceFormError, setPriceFormError] = useState<string | null>(null)
  const [showPriceForm, setShowPriceForm] = useState(false)
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null)
  const [priceModelId, setPriceModelId] = useState<string | null>(null)
  const [priceForm, setPriceForm] = useState<PriceFormState>(EMPTY_PRICE_FORM)

  const selectedModelName =
    priceModelId && models.items.find((m) => m.id === priceModelId)?.displayName

  const loadError = models.error
    ? models.error instanceof ApiError
      ? models.error.message
      : "Could not load provider models."
    : error

  const loadPricing = async (modelId: string) => {
    setPricesLoading(true)
    setPriceError(null)
    try {
      const all = await api.admin.prices.getAll()
      setPrices(all.filter((p) => p.modelId === modelId))
      setPriceModelId(modelId)
    } catch (err) {
      setPriceError(
        err instanceof ApiError ? err.message : "Could not load pricing.",
      )
    } finally {
      setPricesLoading(false)
    }
  }

  const openPricing = (model: ProviderModel) => {
    setPriceModelId(model.id)
    setEditingPriceId(null)
    setPriceForm(EMPTY_PRICE_FORM)
    setPriceFormError(null)
    setShowPriceForm(true)
    void loadPricing(model.id)
  }

  const closePricing = () => {
    setShowPriceForm(false)
    setEditingPriceId(null)
    setPriceModelId(null)
    setPriceForm(EMPTY_PRICE_FORM)
    setPriceFormError(null)
  }

  const handlePriceSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setPriceSaving(true)
    setPriceFormError(null)

    if (!priceModelId) return

    try {
      const effectiveFrom = priceForm.effectiveFrom || new Date().toISOString()
      const effectiveTo = priceForm.effectiveTo || undefined

      const pricingConfigObj =
        priceForm.pricingConfig.trim()
          ? JSON.parse(priceForm.pricingConfig)
          : null

      const dto: CreatePriceInput = {
        modelId: priceModelId,
        pricingType: priceForm.pricingType,
        billingBasis: priceForm.billingBasis,
        pricePerUnitMicros: usdToMicros(priceForm.priceUsd),
        variantKey: priceForm.variantKey || "default",
        effectiveFrom,
        resolution: priceForm.resolution || undefined,
        audio: priceForm.audio,
        pricingConfig: pricingConfigObj,
        ...(effectiveTo ? { effectiveTo } : {}),
      }

      if (editingPriceId) {
        await api.admin.prices.update(editingPriceId, dto as UpdatePriceInput)
      } else {
        await api.admin.prices.create(dto)
      }

      closePricing()
      await loadPricing(priceModelId)
    } catch (err) {
      setPriceFormError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not save pricing.",
      )
    } finally {
      setPriceSaving(false)
    }
  }

  const deletePrice = async (id: string) => {
    if (!confirm("Delete this pricing variant? Prices are append-only.")) return
    try {
      await api.admin.prices.delete(id)
      await loadPricing(priceModelId!)
    } catch (err) {
      setPriceError(
        err instanceof ApiError ? err.message : "Could not delete pricing.",
      )
    }
  }

  const openEditPrice = (price: ModelPrice) => {
    setEditingPriceId(price.id)
    setPriceForm({
      pricingType: price.pricingType as ModelPricingType,
      billingBasis: price.billingBasis as ModelBillingBasis,
      resolution: price.resolution ?? "",
      audio: price.audio ?? false,
      priceUsd: microsToUsd(price.pricePerUnitMicros),
      pricingConfig: JSON.stringify(price.pricingConfig ?? {}),
      variantKey: price.variantKey,
      effectiveFrom:
        typeof price.effectiveFrom === "string"
          ? price.effectiveFrom
          : price.effectiveFrom.toISOString(),
      effectiveTo:
        typeof price.effectiveTo === "string"
          ? price.effectiveTo
          : price.effectiveTo
            ? price.effectiveTo.toISOString()
            : "",
    })
    setPriceFormError(null)
    setShowPriceForm(true)
  }

  const updateField = <K extends keyof ModelFormState>(
    key: K,
    value: ModelFormState[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }))
  }

  const openCreate = () => {
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormError(null)
    setShowForm(true)
  }

  const openEdit = (model: ProviderModel) => {
    setEditingId(model.id)
    setForm(toFormState(model))
    setFormError(null)
    setShowForm(true)
  }

  const closeForm = () => {
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormError(null)
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    setFormError(null)

    try {
      let extraParams: Record<string, unknown> | null = null
      if (form.extraParams.trim()) {
        const parsed: unknown = JSON.parse(form.extraParams)
        if (
          typeof parsed !== "object" ||
          parsed === null ||
          Array.isArray(parsed)
        ) {
          throw new Error("Extra params must be a JSON object.")
        }
        extraParams = parsed as Record<string, unknown>
      }

      let referenceImageLimits: ModelCapabilities["referenceImageLimits"] = null
      if (form.referenceImageLimits.trim()) {
        const parsed = referenceImageLimitsSchema.safeParse(
          JSON.parse(form.referenceImageLimits),
        )
        if (!parsed.success) {
          throw new Error("Reference image limits are invalid.")
        }
        referenceImageLimits = parsed.data
      }

      let referenceSyntax: ModelCapabilities["referenceSyntax"] = null
      if (form.referenceSyntax.trim()) {
        const parsed: unknown = JSON.parse(form.referenceSyntax)
        if (
          typeof parsed !== "object" ||
          parsed === null ||
          Array.isArray(parsed) ||
          typeof (parsed as { token?: unknown }).token !== "string"
        ) {
          throw new Error(
            'Reference syntax must be a JSON object with a "token" string.',
          )
        }
        const syntax = parsed as {
          token: string
          startIndex?: number
          requiresMention?: boolean
          sourceUrl?: string
        }
        referenceSyntax = {
          token: syntax.token,
          startIndex:
            typeof syntax.startIndex === "number" ? syntax.startIndex : 1,
          requiresMention: syntax.requiresMention ?? true,
          sourceUrl: syntax.sourceUrl,
        }
      }

      const capabilities: Partial<ModelCapabilities> = {
        mode: form.mode,
        promptField: form.promptField.trim() || "prompt",
        sourceVideoField: form.sourceVideoField.trim() || null,
        sourceVideoIsArray: form.sourceVideoIsArray,
        negativePromptField: form.negativePromptField.trim() || null,
        aspectRatioField: form.aspectRatioField.trim() || null,
        durationField: form.durationField.trim() || null,
        durationValueType: form.durationValueType,
        resolutionField: form.resolutionField.trim() || null,
        aspectRatios: splitList(form.aspectRatios),
        durations: splitList(form.durations).map((value) =>
          Number.isNaN(Number(value)) ? value : Number(value),
        ),
        resolutions: splitList(form.resolutions),
        referenceImagesField: form.referenceImagesField.trim() || null,
        referenceImagesIsArray: form.referenceImagesIsArray,
        maxReferenceImages: Math.max(
          0,
          Number.parseInt(form.maxReferenceImages, 10) || 0,
        ),
        referenceImageLimits,
        referenceSyntax,
        extraParams,
        docsUrl: form.docsUrl.trim() || null,
        notes: form.notes.trim() || null,
      }

      const payload: CreateProviderModelInput = {
        providerKey: normalizeProviderKey(form.providerKey || "FAL"),
        displayName: form.displayName.trim(),
        modelId: form.modelId.trim(),
        capabilities,
        isActive: form.isActive,
      }

      if (editingId) {
        await api.admin.models.update(editingId, payload)
      } else {
        await api.admin.models.create(payload)
      }

      closeForm()
      models.refresh()
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : "Could not save provider model.",
      )
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (model: ProviderModel) => {
    setError(null)
    try {
      await api.admin.models.update(model.id, {
        isActive: !model.isActive,
      })
      models.refresh()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not update model status.",
      )
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Provider Registry
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Video Models
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Register Fal and Kie models and describe how their request fields
            map to template inputs. Only active models can be selected for
            templates.
          </p>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          <Plus className="h-4 w-4" />
          Add Model
        </button>
      </div>

      {loadError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {loadError}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-line bg-surface p-6 sm:p-8"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">
                {editingId ? "Edit Model" : "Register Model"}
              </h2>
              <p className="mt-1 text-xs text-muted">
                Fields describe the provider request; input mappings are
                configured per template.
              </p>
            </div>
            <button
              type="button"
              onClick={closeForm}
              className="rounded-full p-2 text-muted transition-colors hover:text-foreground"
              aria-label="Close model form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Display name">
              <input
                value={form.displayName}
                onChange={(event) =>
                  updateField("displayName", event.target.value)
                }
                required
                placeholder="Kling O3 Pro - Video Edit"
                className="input"
              />
            </Field>

            <Field label="Model ID" className="lg:col-span-2">
              <input
                value={form.modelId}
                onChange={(event) => updateField("modelId", event.target.value)}
                required
                placeholder="fal-ai/kling-video/o3/pro/video-to-video/edit"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Provider key">
              <input
                value={form.providerKey}
                onChange={(event) =>
                  updateField("providerKey", event.target.value)
                }
                required
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Mode">
              <select
                value={form.mode}
                onChange={(event) =>
                  updateField("mode", event.target.value as TemplateMode)
                }
                className="input"
              >
                {MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Status">
              <select
                value={form.isActive ? "ACTIVE" : "INACTIVE"}
                onChange={(event) =>
                  updateField("isActive", event.target.value === "ACTIVE")
                }
                className="input"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </Field>

            <Field label="Prompt field">
              <input
                value={form.promptField}
                onChange={(event) =>
                  updateField("promptField", event.target.value)
                }
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Source video field">
              <input
                value={form.sourceVideoField}
                onChange={(event) =>
                  updateField("sourceVideoField", event.target.value)
                }
                placeholder="video_url"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Source video is an array">
              <label className="flex h-[42px] items-center gap-2 rounded-xl border border-line-strong bg-base px-4 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={form.sourceVideoIsArray}
                  onChange={(event) =>
                    updateField("sourceVideoIsArray", event.target.checked)
                  }
                  className="h-4 w-4 accent-[var(--color-accent)]"
                />
                Send as array
              </label>
            </Field>

            <Field label="Negative prompt field">
              <input
                value={form.negativePromptField}
                onChange={(event) =>
                  updateField("negativePromptField", event.target.value)
                }
                placeholder="negative_prompt"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Aspect ratio field">
              <input
                value={form.aspectRatioField}
                onChange={(event) =>
                  updateField("aspectRatioField", event.target.value)
                }
                placeholder="aspect_ratio"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Duration field">
              <input
                value={form.durationField}
                onChange={(event) =>
                  updateField("durationField", event.target.value)
                }
                placeholder="duration"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Duration value type">
              <select
                value={form.durationValueType}
                onChange={(event) =>
                  updateField(
                    "durationValueType",
                    event.target.value as "number" | "string",
                  )
                }
                className="input"
              >
                <option value="number">number</option>
                <option value="string">string</option>
              </select>
            </Field>

            <Field label="Resolution field">
              <input
                value={form.resolutionField}
                onChange={(event) =>
                  updateField("resolutionField", event.target.value)
                }
                placeholder="resolution"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Aspect ratios">
              <input
                value={form.aspectRatios}
                onChange={(event) =>
                  updateField("aspectRatios", event.target.value)
                }
                placeholder="16:9, 9:16, 1:1"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Durations">
              <input
                value={form.durations}
                onChange={(event) =>
                  updateField("durations", event.target.value)
                }
                placeholder="5, 10"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Resolutions">
              <input
                value={form.resolutions}
                onChange={(event) =>
                  updateField("resolutions", event.target.value)
                }
                placeholder="720p, 1080p"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Reference images field">
              <input
                value={form.referenceImagesField}
                onChange={(event) =>
                  updateField("referenceImagesField", event.target.value)
                }
                placeholder="image_urls"
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Reference images is an array">
              <label className="flex h-[42px] items-center gap-2 rounded-xl border border-line-strong bg-base px-4 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={form.referenceImagesIsArray}
                  onChange={(event) =>
                    updateField(
                      "referenceImagesIsArray",
                      event.target.checked,
                    )
                  }
                  className="h-4 w-4 accent-[var(--color-accent)]"
                />
                Send as array
              </label>
            </Field>

            <Field label="Max reference images">
              <input
                type="number"
                min={0}
                value={form.maxReferenceImages}
                onChange={(event) =>
                  updateField("maxReferenceImages", event.target.value)
                }
                className="input font-mono text-xs"
              />
            </Field>

            <Field
              label="Reference image limits (JSON)"
              className="sm:col-span-2 lg:col-span-3"
            >
              <textarea
                value={form.referenceImageLimits}
                onChange={(event) =>
                  updateField("referenceImageLimits", event.target.value)
                }
                rows={6}
                placeholder='{ "minWidth": 300, "maxWidth": 6000, "minHeight": 300, "maxHeight": 6000, "minAspectRatio": 0.4, "maxAspectRatio": 2.5, "maxFileSizeBytes": 30000000, "allowedFormats": ["jpeg", "png", "webp", "gif"] }'
                className="input min-h-36 py-3 font-mono text-xs"
              />
            </Field>

            <Field
              label="Reference syntax (JSON)"
              className="sm:col-span-2 lg:col-span-3"
            >
              <textarea
                value={form.referenceSyntax}
                onChange={(event) =>
                  updateField("referenceSyntax", event.target.value)
                }
                rows={4}
                placeholder='{ "token": "@Image{n}", "startIndex": 1, "requiresMention": true, "sourceUrl": "https://fal.ai/models/..." }'
                className="input min-h-28 py-3 font-mono text-xs"
              />
            </Field>

            <Field label="Docs URL" className="lg:col-span-2">
              <input
                value={form.docsUrl}
                onChange={(event) =>
                  updateField("docsUrl", event.target.value)
                }
                placeholder="https://fal.ai/models/..."
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Notes" className="sm:col-span-2 lg:col-span-3">
              <textarea
                value={form.notes}
                onChange={(event) => updateField("notes", event.target.value)}
                rows={3}
                className="input min-h-24 py-3"
              />
            </Field>

            <Field
              label="Extra params (JSON)"
              className="sm:col-span-2 lg:col-span-3"
            >
              <textarea
                value={form.extraParams}
                onChange={(event) =>
                  updateField("extraParams", event.target.value)
                }
                rows={4}
                placeholder='{ "strength": 0.85 }'
                className="input min-h-28 py-3 font-mono text-xs"
              />
            </Field>
          </div>

          {formError && (
            <p className="mt-4 text-xs text-red-400">{formError}</p>
          )}

          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-full border border-line-strong px-5 py-2.5 text-sm font-medium text-muted transition-colors hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
            >
              {saving ? "Saving..." : editingId ? "Save Model" : "Add Model"}
            </button>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-xs uppercase tracking-wider text-muted">
            {models.items.length} {models.items.length === 1 ? "model" : "models"} on this page
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="model-provider-filter"
              className="font-mono text-[11px] uppercase tracking-wider text-muted"
            >
              Provider
            </label>
            <select
              id="model-provider-filter"
              value={providerFilter}
              onChange={(event) =>
                setProviderFilter(event.target.value as ProviderKey | "ALL")
              }
              className="rounded-lg border border-line-strong bg-base px-2 py-1 font-mono text-xs text-foreground"
            >
              <option value="ALL">All providers</option>
              {PROVIDER_KEYS.map((provider) => (
                <option key={provider} value={provider}>
                  {providerLabel(provider)}
                </option>
              ))}
            </select>
            <button
              onClick={models.refresh}
              className="inline-flex items-center gap-2 text-xs text-muted transition-colors hover:text-foreground"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${models.loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {models.loading && models.items.length === 0 ? (
          <p className="px-5 py-10 text-sm text-muted">Loading models...</p>
        ) : models.items.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="font-display text-base font-semibold text-foreground">
              No provider models yet
            </p>
            <p className="mt-1 text-sm text-muted">
              Add a model or run the API seed script.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full table-fixed divide-y divide-line text-left">
              <colgroup>
                <col className="w-[25%]" />
                <col className="w-[12%]" />
                <col className="w-[13%]" />
                <col className="w-[14%]" />
                <col className="w-[10%]" />
                <col className="w-[10%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead className="bg-surface-2/60 font-mono text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-3 py-3">Model</th>
                  <th className="px-3 py-3">Mode</th>
                  <th className="px-3 py-3">Video field</th>
                  <th className="px-3 py-3">Options</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Pricing</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {models.items.map((model) => {
                  const capabilities = capabilitiesOf(model)
                  const aspectRatios = capabilities.aspectRatios ?? []
                  const resolutions = capabilities.resolutions ?? []
                  const durations = capabilities.durations ?? []
                  const modelPrices = prices.filter((p) => p.modelId === model.id)
                  const hasPricing = modelPrices.length > 0
                  const pricingBadgeClass = hasPricing
                    ? "border-accent/30 bg-accent/10 text-accent"
                    : "border-line bg-surface-2 text-faint"
                  return (
                    <tr
                      key={model.id}
                      className="transition-colors hover:bg-surface-2/40"
                    >
                      <td className="px-3 py-4">
                        <div className="flex items-center gap-2">
                          <p
                            className="min-w-0 truncate font-display font-semibold text-foreground"
                            title={model.displayName}
                          >
                            {model.displayName}
                          </p>
                          <span className="shrink-0 rounded border border-line px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-faint">
                            {model.providerKey}
                          </span>
                        </div>
                        <p
                          className="mt-0.5 truncate font-mono text-[11px] text-faint"
                          title={model.modelId}
                        >
                          {model.modelId}
                        </p>
                      </td>
                      <td className="px-3 py-4 font-mono text-[11px] text-muted">
                        <span className="block truncate" title={capabilities.mode ?? undefined}>
                          {capabilities.mode ?? "-"}
                        </span>
                      </td>
                      <td className="px-3 py-4 font-mono text-xs text-muted">
                        <span
                          className="block truncate"
                          title={`${capabilities.sourceVideoField || "-"}${capabilities.sourceVideoIsArray ? "[]" : ""}`}
                        >
                          {capabilities.sourceVideoField || "-"}
                          {capabilities.sourceVideoIsArray ? "[]" : ""}
                        </span>
                      </td>
                      <td className="px-3 py-4">
                        <OptionsCell
                          aspectRatios={aspectRatios}
                          resolutions={resolutions}
                          durations={durations}
                        />
                      </td>
                      <td className="px-3 py-4">
                        <button
                          onClick={() => void toggleStatus(model)}
                          className={`rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                            model.isActive
                              ? "border-accent/30 bg-accent/10 text-accent"
                              : "border-line bg-surface-2 text-faint"
                          }`}
                        >
                          {model.isActive ? "ACTIVE" : "INACTIVE"}
                        </button>
                      </td>
                      <td className="px-3 py-4">
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider transition-colors ${pricingBadgeClass}`}>
                          {modelPrices.length} variant(s)
                        </span>
                      </td>
                      <td className="px-3 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => openEdit(model)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2 py-1.5 text-xs font-medium text-muted transition-colors hover:border-line-strong hover:text-foreground"
                          >
                            <Pencil className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            onClick={() => openPricing(model)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 px-2 py-1.5 text-xs font-medium text-accent transition-colors hover:border-accent hover:text-black"
                          >
                            <Clock className="h-3 w-3" />
                            Pricing
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Pagination
        page={models.page}
        hasPrevious={models.hasPrevious}
        hasNext={models.hasNext}
        loading={models.loading}
        onPrevious={models.previous}
        onNext={models.next}
      />

      {/* Pricing warning for active models without pricing */}
      {models.items.length > 0 && (
        <div className="mt-6 overflow-hidden rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-red-400">
            Pricing warnings
          </p>
          <ul className="mt-1 space-y-1 text-sm text-red-300">
            {models.items
              .filter((m) => m.isActive)
              .filter(
                (m) =>
                  !prices.some((p) => p.modelId === m.id && p.billingBasis),
              )
              .map((m) => (
                <li key={m.id}>
                  Active model <strong>{m.displayName}</strong> has no pricing
                  configuration. Generations will fail until a price is set.
                </li>
              ))}
          </ul>
        </div>
      )}

      {/* Pricing variants table */}
      {priceModelId && (
        <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">
                Pricing Variants
              </h2>
              <p className="mt-1 text-xs text-muted">
                Manage pricing for{selectedModelName}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={closePricing}
                className="rounded-full p-2 text-muted transition-colors hover:text-foreground"
                aria-label="Close pricing"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {priceError && (
            <div className="px-5 py-3 text-sm text-red-400">{priceError}</div>
          )}

          {pricesLoading ? (
            <p className="px-5 py-10 text-sm text-muted">Loading pricing...</p>
          ) : prices.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <p className="font-display text-base font-semibold text-foreground">
                No pricing variants yet
              </p>
              <p className="mt-1 text-sm text-muted">
                Add a pricing variant to enable generations for this model.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-line text-left">
                <thead className="bg-surface-2/60 font-mono text-[11px] uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-5 py-3">Type</th>
                    <th className="px-5 py-3">Basis</th>
                    <th className="px-5 py-3">Resolution</th>
                    <th className="px-5 py-3">Audio</th>
                    <th className="px-5 py-3">Price / unit</th>
                    <th className="px-5 py-3">Variant</th>
                    <th className="px-5 py-3">Effective</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {prices.map((price) => (
                    <tr key={price.id} className="transition-colors hover:bg-surface-2/40">
                      <td className="px-5 py-4 font-mono text-xs text-muted">
                        {price.pricingType}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-muted">
                        {price.billingBasis}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-muted">
                        {price.resolution ?? "any"}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-muted">
                        {price.audio === true ? "On" : price.audio === false ? "Off" : "any"}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-foreground">
                        {formatUsd(price.pricePerUnitMicros)}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-muted">
                        {price.variantKey}
                      </td>
                      <td className="px-5 py-4 font-mono text-xs text-muted">
                        {new Date(price.effectiveFrom).toLocaleDateString()}
                        {price.effectiveTo ? ` → ${new Date(price.effectiveTo).toLocaleDateString()}` : ""}
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          onClick={() => openEditPrice(price)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-line-strong hover:text-foreground"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          onClick={() => deletePrice(price.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-xs font-medium text-red-400 transition-colors hover:border-red-400/30 hover:text-red-400"
                        >
                          <Trash2 className="h-3 w-3" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-line bg-surface/50 p-4">
            <button
              onClick={() => {
                setEditingPriceId(null)
                setPriceForm(EMPTY_PRICE_FORM)
                setPriceFormError(null)
                setShowPriceForm(true)
              }}
              className="inline-flex items-center gap-2 rounded-full border border-accent/40 px-5 py-2.5 text-xs font-semibold text-accent hover:bg-accent/10"
            >
              <Plus className="h-3 w-3" />
              Add Pricing Variant
            </button>
          </div>
        </div>
      )}

      {/* Pricing add/edit form */}
      {showPriceForm && (
        <form
          onSubmit={handlePriceSubmit}
          className="rounded-2xl border border-line bg-surface p-6 sm:p-8"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-foreground">
                {editingPriceId ? "Edit Pricing Variant" : "Add Pricing Variant"}
              </h2>
              <p className="mt-1 text-xs text-muted">
                Prices are stored in micro-USD internally. Enter USD below.
              </p>
            </div>
            <button
              type="button"
              onClick={closePricing}
              className="rounded-full p-2 text-muted transition-colors hover:text-foreground"
              aria-label="Close pricing form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {priceFormError && (
            <p className="mt-4 text-xs text-red-400">{priceFormError}</p>
          )}

          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Pricing type">
              <select
                value={priceForm.pricingType}
                onChange={(event) =>
                  setPriceForm((prev) => ({
                    ...prev,
                    pricingType: event.target.value as ModelPricingType,
                  }))
                }
                className="input font-mono text-xs"
              >
                <option value="PER_SECOND">Per second</option>
                <option value="PER_VIDEO">Per video</option>
                <option value="PER_MEGAPIXEL">Per megapixel</option>
                <option value="PER_1K_TOKENS">Per 1,000 tokens</option>
                <option value="CUSTOM">Custom</option>
              </select>
            </Field>

            <Field label="Billing basis">
              <select
                value={priceForm.billingBasis}
                onChange={(event) =>
                  setPriceForm((prev) => ({
                    ...prev,
                    billingBasis: event.target.value as ModelBillingBasis,
                  }))
                }
                className="input font-mono text-xs"
              >
                <option value="OUTPUT">Output</option>
                <option value="INPUT">Input</option>
                <option value="INPUT_AND_OUTPUT">Input + Output</option>
              </select>
            </Field>

            <Field label="Resolution (optional)">
              <input
                value={priceForm.resolution}
                onChange={(event) =>
                  setPriceForm((prev) => ({ ...prev, resolution: event.target.value }))
                }
                placeholder="1920x1080"
                className="input font-mono text-xs"
              />
              <p className="text-[9px] text-faint">
                Leave empty to match all resolutions
              </p>
            </Field>

            <Field label="Audio">
              <label className="flex h-[42px] items-center gap-2 rounded-xl border border-line-strong bg-base px-4 text-sm text-muted">
                <input
                  type="checkbox"
                  checked={priceForm.audio}
                  onChange={(event) =>
                    setPriceForm((prev) => ({ ...prev, audio: event.target.checked }))
                  }
                  className="h-4 w-4 accent-[var(--color-accent)]"
                />
                {priceForm.audio ? "Audio on" : "Audio off"}
                <span className="text-[9px] text-faint ml-2">
                  (leave unchecked to match any)
                </span>
              </label>
            </Field>

            <Field label="Price per unit (USD)">
              <input
                type="number"
                step="0.000001"
                min="0"
                value={priceForm.priceUsd}
                onChange={(event) =>
                  setPriceForm((prev) => ({ ...prev, priceUsd: event.target.value }))
                }
                placeholder="0.084"
                className="input font-mono text-xs"
              />
              <p className="text-[9px] text-faint">
                Example: 0.084 for $0.084 per billing unit
              </p>
            </Field>

            <Field label="Variant key">
              <input
                value={priceForm.variantKey}
                onChange={(event) =>
                  setPriceForm((prev) => ({ ...prev, variantKey: event.target.value }))
                }
                placeholder="default"
                className="input font-mono text-xs"
              />
              <p className="text-[9px] text-faint">
                Unique key for this pricing variant
              </p>
            </Field>

            <Field label="Effective from">
              <input
                type="datetime-local"
                value={priceForm.effectiveFrom}
                onChange={(event) =>
                  setPriceForm((prev) => ({ ...prev, effectiveFrom: event.target.value }))
                }
                className="input font-mono text-xs"
              />
            </Field>

            <Field label="Effective to (optional)">
              <input
                type="datetime-local"
                value={priceForm.effectiveTo}
                onChange={(event) =>
                  setPriceForm((prev) => ({ ...prev, effectiveTo: event.target.value }))
                }
                className="input font-mono text-xs"
              />
              <p className="text-[9px] text-faint">
                Leave empty for ongoing pricing
              </p>
            </Field>

            <Field
              label="Pricing config (JSON, optional)"
              className="sm:col-span-2 lg:col-span-3"
            >
              <textarea
                value={priceForm.pricingConfig}
                onChange={(event) =>
                  setPriceForm((prev) => ({ ...prev, pricingConfig: event.target.value }))
                }
                rows={3}
                placeholder='{ "key": "value" }'
                className="input min-h-24 py-3 font-mono text-xs"
              />
              <p className="text-[9px] text-faint">
                Type-specific configuration. Stored as-is, never executed.
              </p>
            </Field>
          </div>

          <div className="mt-6 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={closePricing}
              className="rounded-full border border-line-strong px-5 py-2.5 text-sm font-medium text-muted transition-colors hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={priceSaving}
              className="rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
            >
              {priceSaving ? "Saving..." : editingPriceId ? "Save Pricing" : "Add Pricing"}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

function Field({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <label className={`flex flex-col gap-2 ${className || ""}`}>
      <span className="font-display text-[11px] font-semibold uppercase tracking-wider text-muted">
        {label}
      </span>
      {children}
    </label>
  )
}

function OptionsCell({
  aspectRatios,
  resolutions,
  durations,
}: {
  aspectRatios: Array<string | number>
  resolutions: Array<string | number>
  durations: Array<string | number>
}) {
  const ref = useRef<HTMLDivElement>(null)
  const tooltipId = useId()
  const [pos, setPos] = useState<{ top: number; left: number; above: boolean } | null>(null)

  const groups = [
    { label: "Aspect ratios", items: aspectRatios.map(String) },
    { label: "Resolutions", items: resolutions.map(String) },
    { label: "Durations", items: durations.map((d) => `${d}s`) },
  ].filter((group) => group.items.length > 0)

  const show = () => {
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    const above = rect.bottom > window.innerHeight - 180
    setPos({ top: above ? rect.top - 8 : rect.bottom + 8, left: rect.left, above })
  }
  const hide = () => setPos(null)

  // Close on scroll so the popover never floats away from its cell
  useEffect(() => {
    if (!pos) return
    window.addEventListener("scroll", hide, true)
    return () => window.removeEventListener("scroll", hide, true)
  }, [pos])

  if (groups.length === 0) return <span className="text-faint">-</span>

  const summary = groups
    .map((g) => (g.items.length > 1 ? `${g.items[0]} +${g.items.length - 1}` : g.items[0]))
    .join(" · ")

  return (
    <>
      <div
        ref={ref}
        tabIndex={0}
        aria-describedby={pos ? tooltipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onKeyDown={(event) => event.key === "Escape" && hide()}
        className="max-w-[220px] cursor-default truncate whitespace-nowrap rounded bg-surface-2 px-2 py-1 font-mono text-[10px] text-muted outline-none focus-visible:ring-1 focus-visible:ring-accent"
      >
        {summary}
      </div>

      {pos &&
        createPortal(
          <div
            id={tooltipId}
            role="tooltip"
            style={{
              position: "fixed",
              top: pos.top,
              left: pos.left,
              transform: pos.above ? "translateY(-100%)" : undefined,
              zIndex: 50,
            }}
            className="min-w-48 space-y-2 rounded-xl border border-line-strong bg-surface-2 p-3 shadow-xl"
          >
            {groups.map((group) => (
              <div key={group.label}>
                <p className="font-mono text-[10px] uppercase tracking-wider text-faint">
                  {group.label}
                </p>
                <p className="mt-0.5 font-mono text-xs text-foreground">
                  {group.items.join(", ")}
                </p>
              </div>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
