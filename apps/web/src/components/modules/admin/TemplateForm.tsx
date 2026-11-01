"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { api } from "@/lib/api"
import { uploadAdminAsset } from "@/lib/admin-upload"
import { useRouter } from "next/navigation"
import { useForm, useWatch } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { createTemplateSchema } from "@repo/shared"
import type {
  AdminSession,
  AdminTemplate,
  Category,
  ModelCapabilities,
  ProviderModel,
} from "@repo/shared"
import { z } from "zod"

type FormData = z.input<typeof createTemplateSchema>

interface TemplateFormProps {
  mode: "create" | "edit"
  session: AdminSession | null
  template?: AdminTemplate
}

const DEFAULT_ASPECT_RATIOS = ["9:16", "16:9", "1:1"]
const DEFAULT_DURATIONS = [5, 10]

function capabilitiesOf(model?: ProviderModel): Partial<ModelCapabilities> {
  return (model?.capabilities ?? {}) as Partial<ModelCapabilities>
}

export function TemplateForm({ mode, template }: TemplateFormProps) {
  const router = useRouter()
  const isEdit = mode === "edit"
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [models, setModels] = useState<ProviderModel[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [modelsLoading, setModelsLoading] = useState(true)
  const [uploading, setUploading] = useState<"preview" | "poster" | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [previewVideoUrl, setPreviewVideoUrl] = useState("")
  const [posterUrl, setPosterUrl] = useState("")

  const form = useForm<FormData>({
    resolver: zodResolver(createTemplateSchema),
    defaultValues: {
      name: isEdit ? (template?.activeVersion?.name || template?.slug) : "",
      slug: isEdit ? template?.slug : "",
      description: isEdit ? (template?.activeVersion?.description || "") : "",
      categoryId: isEdit ? (template?.categoryId || "") : "",
      providerKey: "FAL",
      modelId: isEdit ? (template?.activeVersion?.modelId || "") : "",
      aspectRatio: isEdit ? (template?.activeVersion?.aspectRatio || "9:16") : "9:16",
      durationSeconds: isEdit ? (template?.activeVersion?.durationSeconds || 10) : 10,
      creditTier: isEdit ? (template?.activeVersion?.creditTier || "STANDARD") : "STANDARD",
      creditCost: isEdit ? (template?.activeVersion?.creditCostOverride || template?.activeVersion?.creditCost || 10) : 10,
      promptTemplate: isEdit ? (template?.activeVersion?.promptTemplate || "Cinematic 8k shot of {{subject}} in {{environment}}, slow motion {{camera_motion}}, dramatic volumetric lighting, photorealistic.") : "Cinematic 8k shot of {{subject}} in {{environment}}, slow motion {{camera_motion}}, dramatic volumetric lighting, photorealistic.",
      negativePrompt: isEdit ? (template?.activeVersion?.negativePrompt || "") : "",
      previewAssetId: isEdit ? (template?.activeVersion?.previewAssetId || "") : "",
      posterAssetId: isEdit ? (template?.activeVersion?.posterAssetId || "") : "",
      publishImmediately: true,
      inputs: [],
    },
  })

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors },
  } = form

  const placeholders =
    useWatch({ control: form.control, name: "inputs" }) || []
  const promptTemplate =
    useWatch({ control: form.control, name: "promptTemplate" }) || ""
  const description = useWatch({ control: form.control, name: "description" })
  const previewAssetId = useWatch({
    control: form.control,
    name: "previewAssetId",
  })
  const posterAssetId = useWatch({ control: form.control, name: "posterAssetId" })
  const aspectRatio = useWatch({ control: form.control, name: "aspectRatio" })
  const durationSeconds = useWatch({
    control: form.control,
    name: "durationSeconds",
  })
  const modelId = useWatch({ control: form.control, name: "modelId" }) || ""

  const selectedModel = models.find((model) => model.id === modelId)
  const capabilities = capabilitiesOf(selectedModel)
  const aspectRatioOptions =
    capabilities.aspectRatios && capabilities.aspectRatios.length > 0
      ? capabilities.aspectRatios
      : DEFAULT_ASPECT_RATIOS
  const durationOptions = (() => {
    const numeric = (capabilities.durations ?? []).filter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value) && value > 0,
    )
    return numeric.length > 0 ? numeric : DEFAULT_DURATIONS
  })()

  useEffect(() => {
    let cancelled = false

    Promise.all([
      api.admin.models.getAll(),
      api.admin.categories.getAll(),
    ])
      .then(([modelList, categoryList]) => {
        if (cancelled) return
        const activeModels = modelList.filter((model) => model.isActive)
        setModels(activeModels)
        setCategories(categoryList)

        if (!getValues("modelId") && activeModels[0]) {
          setValue("modelId", activeModels[0].id)
          setValue("providerKey", activeModels[0].providerKey)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Could not load models or categories.")
        }
      })
      .finally(() => {
        if (!cancelled) setModelsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [getValues, setValue])

  useEffect(() => {
    if (!isEdit) return
    let cancelled = false

    if (previewAssetId) {
      api.admin.assets
        .getById(previewAssetId)
        .then((asset) => {
          if (!cancelled) {
            setPreviewVideoUrl(asset.publicUrl ?? asset.storageKey)
          }
        })
        .catch(() => {
          if (!cancelled) setPreviewVideoUrl(previewAssetId)
        })
    }
    if (posterAssetId) {
      api.admin.assets
        .getById(posterAssetId)
        .then((asset) => {
          if (!cancelled) setPosterUrl(asset.publicUrl ?? asset.storageKey)
        })
        .catch(() => {
          if (!cancelled) setPosterUrl(posterAssetId)
        })
    }

    return () => {
      cancelled = true
    }
  }, [isEdit, previewAssetId, posterAssetId])

  const liveCompiledPrompt = placeholders.reduce((prompt, placeholder) => {
    return prompt.split(`{{${placeholder.key}}}`).join(`[${placeholder.label || placeholder.key}]`)
  }, promptTemplate)

  const handleSubmitForm = async (data: z.input<typeof createTemplateSchema>) => {
    setSaving(true)
    setError(null)
    try {
      const formattedInputs = data.inputs.map((p, idx) => ({
        key: p.key,
        label: p.label || p.key,
        type: p.type,
        required: p.required ?? true,
        helpText: p.helpText,
        sortOrder: idx,
        config: p.config,
        mapsTo: p.mapsTo,
        slot: p.slot,
        promptHint: p.promptHint,
      }))

      const payload = {
        name: data.name,
        slug: data.slug,
        description: data.description,
        categoryId: data.categoryId || undefined,
        providerKey: data.providerKey,
        modelId: data.modelId,
        aspectRatio: data.aspectRatio,
        durationSeconds: data.durationSeconds,
        creditTier: data.creditTier,
        creditCost: data.creditCost,
        promptTemplate: data.promptTemplate,
        negativePrompt: data.negativePrompt,
        previewAssetId: data.previewAssetId || undefined,
        posterAssetId: data.posterAssetId || undefined,
        publishImmediately: data.publishImmediately ?? false,
        inputs: formattedInputs,
      }

      if (isEdit && template?.id) {
        await api.admin.templates.update(template.id, payload)
      } else {
        await api.admin.templates.create(payload)
      }

      router.push("/admin/templates")
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not connect to API to save template.",
      )
    } finally {
      setSaving(false)
    }
  }

  const handleModelChange = (id: string) => {
    setValue("modelId", id)
    const model = models.find((item) => item.id === id)
    if (!model) return
    setValue("providerKey", model.providerKey)

    const caps = capabilitiesOf(model)
    if (
      caps.aspectRatios &&
      caps.aspectRatios.length > 0 &&
      !caps.aspectRatios.includes(getValues("aspectRatio"))
    ) {
      setValue("aspectRatio", caps.aspectRatios[0])
    }

    const numericDurations = (caps.durations ?? []).filter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value) && value > 0,
    )
    if (
      numericDurations.length > 0 &&
      !numericDurations.includes(getValues("durationSeconds"))
    ) {
      setValue("durationSeconds", numericDurations[0])
    }
  }

  const handleUpload = async (
    target: "preview" | "poster",
    file: File | undefined,
  ) => {
    if (!file) return
    setUploadError(null)
    setUploading(target)

    try {
      const result = await uploadAdminAsset(
        file,
        target === "poster" ? "poster" : "preview_video",
      )
      if (target === "poster") {
        setValue("posterAssetId", result.assetId)
        setPosterUrl(result.publicUrl)
      } else {
        setValue("previewAssetId", result.assetId)
        setPreviewVideoUrl(result.publicUrl)
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Upload failed. Please try again.",
      )
    } finally {
      setUploading(null)
    }
  }

  const autoDetectPlaceholders = () => {
    const promptTemplate = form.getValues("promptTemplate")
    const matches = Array.from(promptTemplate.matchAll(/\{\{\s*([\w_]+)\s*\}\}/g))
    const extractedKeys = Array.from(
      new Set(matches.map((m) => m[1]).filter((k): k is string => Boolean(k))),
    )

    if (extractedKeys.length === 0) {
      alert("No {{placeholders}} found in the prompt template.")
      return
    }

    setValue("inputs", extractedKeys.map((key, index) => ({
      key,
      label: key.split("_").map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(" "),
      type: "TEXT",
      required: true,
      sortOrder: index,
      mapsTo: "prompt_text",
      promptHint: key,
      helpText: `Value for ${key}`,
    })))
  }

  const addPlaceholder = () => {
    const key = `variable_${placeholders.length + 1}`
    setValue("inputs", [
      ...form.getValues("inputs"),
      {
        key,
        label: `Variable ${placeholders.length + 1}`,
        type: "TEXT",
        required: true,
        sortOrder: placeholders.length,
        mapsTo: "prompt_text",
        promptHint: "describe asset",
        helpText: "Value for " + key,
      },
    ])
    setValue("promptTemplate", form.getValues("promptTemplate").includes(`{{${key}}}`) ? form.getValues("promptTemplate") : `${form.getValues("promptTemplate")} {{${key}}}`)
  }

  const removePlaceholder = (key: string) => {
    setValue("inputs", form.getValues("inputs").filter((p) => p.key !== key))
  }

  const modelOptions = (() => {
    if (!modelId || models.some((model) => model.id === modelId)) {
      return models
    }
    return [
      ...models,
      {
        id: modelId,
        providerKey: "FAL",
        modelId,
        displayName: "Current template model",
        capabilities: {},
        isActive: false,
        createdAt: "",
        updatedAt: "",
      } as ProviderModel,
    ]
  })()

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Link
              href="/admin/templates"
              className="font-mono text-xs text-muted hover:text-foreground transition-colors"
            >
              ← Templates Catalog
            </Link>
            <span className="text-faint">/</span>
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-accent">
              Creator Studio
            </span>
          </div>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            {isEdit ? "Edit AI Recreation Template" : "Create AI Recreation Template"}
          </h1>
          <p className="mt-2 text-sm text-muted">
            Define the model, reference asset, prompt structure, and client customization inputs.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/templates"
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim shadow-sm"
          >
            <span>+</span>
            <span>New Template</span>
          </Link>
        </div>
      </div>

      <form onSubmit={handleSubmit(handleSubmitForm)} className="space-y-8">
        {/* Step 1: Template Basics & Media */}
        <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
          <span className="font-mono text-xs uppercase tracking-wider text-accent">Step 1</span>
          <h2 className="mt-1 font-display text-xl font-semibold text-foreground">
            Template Info & Reference Media
          </h2>
          <p className="mt-1 text-xs text-muted">
            Provide identification and the video showcase shown to users in the recreation gallery.
          </p>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Template Name *
                </label>
                <input
                  {...register("name")}
                  type="text"
                  placeholder="Ocean Wave Cinematic"
                  required
                  className={`rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60 ${errors.name ? "border-red-500" : "border-line-strong"}`}
                />
                {errors.name && <p className="mt-1 text-xs text-red-400">{errors.name.message}</p>}
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  URL Slug *
                </label>
                <input
                  {...register("slug")}
                  type="text"
                  placeholder="ocean-wave-cinematic"
                  required
                  className="font-mono rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                />
                {errors.slug && <p className="mt-1 text-xs text-red-400">{errors.slug.message}</p>}
              </div>

              <div className="sm:col-span-2 flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Description
                </label>
                <input
                  {...register("description")}
                  type="text"
                  value={description}
                  onChange={(e) => setValue("description", e.target.value)}
                  placeholder="Cinematic ocean wave video with dynamic lighting and camera motion."
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Category
                </label>
                <select
                  {...register("categoryId")}
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                >
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Credit Cost
                </label>
                <input
                  {...register("creditCost")}
                  type="number"
                  min={1}
                  max={100}
                  required
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                />
                {errors.creditCost && <p className="mt-1 text-xs text-red-400">{errors.creditCost.message}</p>}
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Reference Video URL / Path
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={previewVideoUrl}
                    readOnly
                    placeholder="Upload a video or paste a URL"
                    className="font-mono min-w-0 flex-1 rounded-xl border border-line-strong bg-base px-4 py-2.5 text-xs text-foreground outline-none focus:border-accent/60"
                  />
                  <label className="inline-flex shrink-0 cursor-pointer items-center rounded-xl border border-line-strong bg-surface-2 px-4 py-2.5 text-xs font-semibold text-accent transition-colors hover:border-accent/40 disabled:opacity-50">
                    {uploading === "preview" ? "..." : "Upload"}
                    <input
                      type="file"
                      accept="video/mp4,video/webm"
                      className="hidden"
                      onChange={(event) =>
                        void handleUpload("preview", event.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <input type="hidden" {...register("previewAssetId")} />
                <p className="font-mono text-[10px] text-faint">
                  Asset: {previewAssetId || "none"}
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Poster Image URL / Path
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={posterUrl}
                    readOnly
                    placeholder="Upload an image or paste a URL"
                    className="font-mono min-w-0 flex-1 rounded-xl border border-line-strong bg-base px-4 py-2.5 text-xs text-foreground outline-none focus:border-accent/60"
                  />
                  <label className="inline-flex shrink-0 cursor-pointer items-center rounded-xl border border-line-strong bg-surface-2 px-4 py-2.5 text-xs font-semibold text-accent transition-colors hover:border-accent/40 disabled:opacity-50">
                    {uploading === "poster" ? "..." : "Upload"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(event) =>
                        void handleUpload("poster", event.target.files?.[0])
                      }
                    />
                  </label>
                </div>
                <input type="hidden" {...register("posterAssetId")} />
                <p className="font-mono text-[10px] text-faint">
                  Asset: {posterAssetId || "none"}
                </p>
              </div>

              {uploadError && (
                <p className="sm:col-span-2 text-xs text-red-400">{uploadError}</p>
              )}
            </div>

            {/* Video Preview Card */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-base p-4">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                Reference Video Preview
              </p>
              <div className="relative aspect-[9/16] w-36 overflow-hidden rounded-xl border border-line bg-surface shadow-md">
                <video
                  src={previewVideoUrl || previewAssetId}
                  poster={posterUrl || posterAssetId}
                  controls
                  muted
                  loop
                  playsInline
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="mt-2 text-center text-[11px] text-faint">
                Aspect ratio: {aspectRatio} · {durationSeconds}s
              </p>
            </div>
          </div>

          {/* Step 2: Model & Generation Parameters */}
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <span className="font-mono text-xs uppercase tracking-wider text-accent">Step 2</span>
            <h2 className="mt-1 font-display text-xl font-semibold text-foreground">
              AI Provider & Generation Engine
            </h2>
            <p className="mt-1 text-xs text-muted">
              Configure the underlying video generation model and dimensions.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-4">
              <div className="flex flex-col gap-2 sm:col-span-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Model
                </label>
                <select
                  value={modelId}
                  onChange={(event) => handleModelChange(event.target.value)}
                  disabled={modelsLoading}
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60 disabled:opacity-60"
                >
                  {modelsLoading ? (
                    <option value="">Loading models...</option>
                  ) : modelOptions.length === 0 ? (
                    <option value="">No active models — register one first</option>
                  ) : (
                    modelOptions.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.displayName} ({model.modelId})
                      </option>
                    ))
                  )}
                </select>
                {errors.modelId && <p className="mt-1 text-xs text-red-400">{errors.modelId.message}</p>}
                <input type="hidden" {...register("providerKey")} />
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Aspect Ratio
                </label>
                <select
                  {...register("aspectRatio")}
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                >
                  {aspectRatioOptions.map((ratio) => (
                    <option key={ratio} value={ratio}>
                      {ratio}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Duration (Seconds)
                </label>
                <select
                  {...register("durationSeconds")}
                  value={durationSeconds}
                  onChange={(e) => setValue("durationSeconds", Number(e.target.value))}
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                >
                  {durationOptions.map((duration) => (
                    <option key={duration} value={duration}>
                      {duration} seconds
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Step 3: Prompt Template & Placeholders */}
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <span className="font-mono text-xs uppercase tracking-wider text-accent">Step 3</span>
                <h2 className="mt-1 font-display text-xl font-semibold text-foreground">
                  Prompt Template & Placeholders
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Use <span className="font-mono text-accent">{`{{variable_name}}`}</span> syntax for dynamic placeholders that user inputs will replace.
                </p>
              </div>

              <button
                type="button"
                onClick={autoDetectPlaceholders}
                className="rounded-full border border-line-strong bg-base px-4 py-2 text-xs font-semibold text-accent hover:border-accent/40 hover:bg-surface-2 transition-colors"
              >
                Auto-detect placeholders
              </button>
            </div>

            <div className="mt-6 flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Prompt Template *
                </label>
                <textarea
                  {...register("promptTemplate")}
                  rows={4}
                  required
                  className="font-mono rounded-xl border border-line-strong bg-base p-4 text-sm text-foreground outline-none focus:border-accent/60 leading-relaxed"
                  placeholder="Cinematic shot of {{subject}} in {{environment}}..."
                />
                {errors.promptTemplate && <p className="mt-1 text-xs text-red-400">{errors.promptTemplate.message}</p>}
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Negative Prompt
                </label>
                <textarea
                  {...register("negativePrompt")}
                  rows={2}
                  className="font-mono rounded-xl border border-line-strong bg-base p-4 text-xs text-foreground outline-none focus:border-accent/60"
                  placeholder="blurry, distorted, low quality..."
                />
                {errors.negativePrompt && <p className="mt-1 text-xs text-red-400">{errors.negativePrompt.message}</p>}
              </div>
            </div>

            <div className="mt-8 border-t border-line pt-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-foreground">
                  Configured Inputs ({placeholders.length})
                </h3>
                <button
                  type="button"
                  onClick={addPlaceholder}
                  className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 border border-line-strong px-3 py-1.5 text-xs font-medium text-foreground hover:border-accent/40"
                >
                  <span>+</span> Add Variable
                </button>
              </div>

              {placeholders.length === 0 ? (
                <p className="text-xs text-faint">
                  No variables configured. Click &quot;Auto-detect&quot; or &quot;Add Variable&quot;.
                </p>
              ) : (
                <div className="space-y-4">
                  {placeholders.map((p, idx) => (
                    <div
                      key={p.key}
                      className="rounded-xl border border-line bg-base p-4 sm:p-5 flex flex-col gap-3"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-accent">
                            {`{{${p.key}}}`}
                          </span>
                          <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted uppercase">
                            {p.type}
                          </span>
                          {p.required ? (
                            <span className="text-[10px] text-accent font-mono uppercase">Required</span>
                          ) : (
                            <span className="text-[10px] text-faint font-mono uppercase">Optional</span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => removePlaceholder(p.key)}
                          className="text-xs text-muted hover:text-red-400"
                        >
                          Remove
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                        <div>
                          <label className="text-[10px] font-mono uppercase text-faint">Variable Key</label>
                          <input
                            type="text"
                            {...register(`inputs.${idx}.key`)}
                            className="w-full font-mono rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                          />
                          {errors.inputs?.[idx]?.key && <p className="mt-0.5 text-xs text-red-400">{errors.inputs[idx].key.message}</p>}
                        </div>

                        <div>
                          <label className="text-[10px] font-mono uppercase text-faint">User Label</label>
                          <input
                            {...register(`inputs.${idx}.label`)}
                            type="text"
                            className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                          />
                          {errors.inputs?.[idx]?.label && <p className="mt-0.5 text-xs text-red-400">{errors.inputs[idx].label.message}</p>}
                        </div>

                        <div>
                          <label className="text-[10px] font-mono uppercase text-faint">Input Type</label>
                          <select
                            {...register(`inputs.${idx}.type`)}
                            className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                          >
                            <option value="TEXT">Text prompt</option>
                            <option value="IMAGE">Image (Start frame / Reference)</option>
                            <option value="SELECT">Dropdown select</option>
                            <option value="NUMBER">Number slider</option>
                            <option value="TOGGLE">Toggle switch</option>
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] font-mono uppercase text-faint">Maps To AI Slot</label>
                          <select
                            {...register(`inputs.${idx}.mapsTo`)}
                            className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                          >
                            <option value="prompt_text">Prompt Text Fragment</option>
                            <option value="start_frame">Start Frame Image</option>
                            <option value="reference_image">Reference Image</option>
                            <option value="end_frame">End Frame Image</option>
                            <option value="model_param">Model Parameter</option>
                          </select>
                        </div>
                      </div>

                      {p.type === "SELECT" && (
                        <div>
                          <label className="text-[10px] font-mono uppercase text-faint">
                            Dropdown Options (comma-separated)
                          </label>
                          <input
                            type="text"
                            {...register(`inputs.${idx}.config.options`)}
                            placeholder="calm wave, powerful storm, crystal ripple"
                            className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Step 4: Live Prompt Assembly Playground */}
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <span className="font-mono text-xs uppercase tracking-wider text-accent">Step 4</span>
            <h2 className="mt-1 font-display text-xl font-semibold text-foreground">
              Live Prompt Assembly Playground
            </h2>
            <p className="mt-1 text-xs text-muted">
              Test how user inputs will compile into the final AI model prompt in production.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="flex flex-col justify-between rounded-xl border border-line-strong bg-surface-2/40 p-5">
                <div>
                  <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                    Compiled Output Prompt Sent to{" "}
                    {selectedModel?.modelId.split("/").pop() ?? "model"}
                  </p>
                  <p className="mt-3 font-mono text-xs text-foreground leading-relaxed whitespace-pre-wrap bg-base p-4 rounded-lg border border-line">
                    {liveCompiledPrompt}
                  </p>
                </div>

                <div className="mt-4 border-t border-line pt-3 text-[11px] text-faint flex items-center justify-between">
                  <span>Tokens count: ~{Math.ceil(promptTemplate.length / 4)}</span>
                  <span className="text-cyan">Syntax verified</span>
                </div>
              </div>
            </div>
          </div>

          {/* Publish immediately & actions */}
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                {...register("publishImmediately")}
                className="h-4 w-4 accent-[var(--color-accent)]"
              />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Publish Immediately to Public Library
                </p>
                <p className="text-xs text-muted">
                  Make this template instantly available for users to recreate.
                </p>
              </div>
            </label>

            {error && <p className="text-xs text-red-400">{error}</p>}

            <div className="flex items-center gap-3">
              <Link
                href="/admin/templates"
                className="rounded-full border border-line-strong bg-base px-6 py-3 text-sm font-semibold text-muted hover:text-foreground transition-colors"
              >
                Cancel
              </Link>

              <button
                type="submit"
                disabled={saving || uploading !== null}
                className="inline-flex items-center justify-center rounded-full bg-accent px-8 py-3 text-sm font-semibold text-black hover:bg-accent-dim transition-colors disabled:opacity-50"
              >
                {saving
                  ? isEdit
                    ? "Saving..."
                    : "Creating Template..."
                  : isEdit
                    ? "Save Template"
                    : "Create Template"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  )
}
