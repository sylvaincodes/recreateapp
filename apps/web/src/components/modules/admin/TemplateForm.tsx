"use client"

import { BusyOverlay } from "@/components/ui"
import { uploadAdminAsset } from "@/lib/admin-upload"
import { api, ApiError } from "@/lib/api"
import {
  readVideoMetadata,
  type VideoMetadata,
} from "@/lib/read-video-duration"
import {
  fieldPathForServerIssue,
  flattenFieldErrors,
  groupIssuesByStep,
  isAbortError,
  STEP_LABELS,
  stepForField,
  summarizeIssues,
} from "@/lib/template-form-errors"
import {
  initialUploadState,
  isAnyUploadBusy,
  uploadReducer,
} from "@/lib/upload-state"
import { zodResolver } from "@hookform/resolvers/zod"
import type {
  AdminSession,
  AdminTemplate,
  AdminTemplateVersion,
  Category,
  CreateTemplateInput,
  ModelCapabilities,
  ProviderCatalogResponse,
  ProviderModel,
  TemplateMode,
} from "@repo/shared"
import {
  buildModelPickerItems,
  compilePrompt,
  createTemplateSchema,
  describeReferenceImageLimits,
  describeReferenceVideoLimits,
  extractPlaceholders,
  groupModelPickerItems,
  inputDefaultValue,
  normalizeInputOptions,
  normalizeSlug,
  providerLabel,
  referenceVideoAccept,
  resolveReferenceImageLimits,
  resolveReferenceVideoLimits,
  validateReferenceVideoMetadata,
  type ModelPickerItem,
} from "@repo/shared"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useForm, useWatch, type FieldErrors } from "react-hook-form"
import { z } from "zod"

type FormData = z.input<typeof createTemplateSchema>
type FormInput = NonNullable<FormData["inputs"]>[number]
type UploadTarget = "preview" | "poster"

interface TemplateFormProps {
  mode: "create" | "edit"
  session: AdminSession | null
  template?: AdminTemplate
}

const DEFAULT_ASPECT_RATIOS = ["9:16", "16:9", "1:1"]
const DEFAULT_DURATIONS = [5, 10]
const DEFAULT_PROMPT =
  "Cinematic 8k shot of {{subject}} in {{environment}}, slow motion {{camera_motion}}, dramatic volumetric lighting, photorealistic."

const EMPTY_CAPABILITIES: Partial<ModelCapabilities> = {}

function capabilitiesOf(model?: ProviderModel): Partial<ModelCapabilities> {
  return (model?.capabilities ?? EMPTY_CAPABILITIES) as Partial<ModelCapabilities>
}

function formatMicros(value: number | null | undefined): string {
  return value === null || value === undefined
    ? "—"
    : `$${(value / 1_000_000).toFixed(4)}`
}

function toFormInput(
  input: NonNullable<AdminTemplateVersion["inputs"]>[number],
  index: number,
): FormInput {
  const config = (input.config ?? input.configJson ?? {}) as Record<string, unknown>
  return {
    key: input.key,
    label: input.label || input.key,
    type: input.type as FormInput["type"],
    helpText: input.helpText ?? undefined,
    required: input.required ?? true,
    sortOrder: input.sortOrder ?? index,
    config:
      Array.isArray(config.options)
        ? { ...config, options: config.options.join(", ") }
        : config,
    mapsTo: (input.mapsTo ?? "PROMPT_TEXT") as FormInput["mapsTo"],
    slot: typeof input.slot === "number" ? input.slot : undefined,
    promptHint: input.promptHint ?? undefined,
  }
}

function titleFromKey(key: string) {
  return key
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

function focusField(path: string) {
  const element = document.querySelector<HTMLElement>(
    `[name="${CSS.escape(path)}"]`,
  )
  if (element) {
    element.scrollIntoView({ behavior: "smooth", block: "center" })
    element.focus({ preventScroll: true })
    return
  }

  document
    .getElementById(`step-${stepForField(path)}`)
    ?.scrollIntoView({ behavior: "smooth", block: "start" })
}

export function TemplateForm({ mode, template }: TemplateFormProps) {
  const router = useRouter()
  const isEdit = mode === "edit"
  const source = template?.draftVersion ?? template?.activeVersion ?? null
  const slugLocked = isEdit && Boolean(template?.publishedVersionId)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [slugTouched, setSlugTouched] = useState(isEdit)
  const [models, setModels] = useState<ProviderModel[]>([])
  const [catalog, setCatalog] = useState<ProviderCatalogResponse>({
    enabledProviders: [],
    prices: [],
  })
  const [modeFilter, setModeFilter] = useState<string>("ALL")
  const [categories, setCategories] = useState<Category[]>([])
  const [modelsStatus, setModelsStatus] = useState<
    "loading" | "ready" | "error"
  >("loading")
  const [reloadKey, setReloadKey] = useState(0)
  const [previewUrl, setPreviewUrl] = useState("")
  const [posterUrl, setPosterUrl] = useState("")
  const [detectedPreviewAspectRatio, setDetectedPreviewAspectRatio] = useState<
    string | null
  >(null)
  const [resolvedPricing, setResolvedPricing] = useState<{
    providerCostUsd: number
    customerPriceUsd: number
    creditsPerGeneration: number
    creditConversion: number
    status: string
    markupPercent: number
  } | null>(null)
  const [pricingLoading, setPricingLoading] = useState(false)
  const [editingReferenceDuration, setEditingReferenceDuration] = useState(false)
  const [activeUpload, setActiveUpload] = useState<UploadTarget | null>(null)
  const [previewUpload, dispatchPreview] = useReducer(
    uploadReducer,
    initialUploadState,
  )
  const [posterUpload, dispatchPoster] = useReducer(
    uploadReducer,
    initialUploadState,
  )
  const uploadAbortRef = useRef<AbortController | null>(null)

  const form = useForm<FormData>({
    resolver: zodResolver(createTemplateSchema),
    defaultValues: {
      name: source?.name ?? "",
      slug: template?.slug ?? "",
      description: source?.description ?? "",
      categoryId: template?.categoryId ?? "",
      modelId: source?.modelId ?? "",
      aspectRatio: source?.aspectRatio ?? "9:16",
      durationSeconds:
        source?.durationSeconds && source.durationSeconds > 0
          ? source.durationSeconds
          : 10,
      referenceVideoDurationSec:
        source?.referenceVideoDurationSec && source.referenceVideoDurationSec > 0
          ? source.referenceVideoDurationSec
          : undefined,
      resolution: source?.resolution ?? "1080p",
      accessLevel: source?.accessLevel ?? "FREE",
      promptTemplate: source?.promptTemplate ?? DEFAULT_PROMPT,
      negativePrompt: source?.negativePrompt ?? "",
      previewAssetId: source?.previewAssetId ?? "",
      posterAssetId: source?.posterAssetId ?? "",
      publishImmediately: false,
      inputs: (source?.inputs ?? []).map(toFormInput),
    },
  })

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    trigger,
    setError: setFieldError,
    formState: { errors },
  } = form

  const inputs = useWatch({ control: form.control, name: "inputs" }) ?? []
  const promptTemplate =
    useWatch({ control: form.control, name: "promptTemplate" }) ?? ""
  const name = useWatch({ control: form.control, name: "name" }) ?? ""
  const aspectRatio =
    useWatch({ control: form.control, name: "aspectRatio" }) ?? "9:16"
  const durationSeconds =
    useWatch({ control: form.control, name: "durationSeconds" }) ?? 10
  const referenceVideoDurationSec = useWatch({
    control: form.control,
    name: "referenceVideoDurationSec",
  })
  const resolution = useWatch({ control: form.control, name: "resolution" }) ?? ""
  const previewAssetId =
    useWatch({ control: form.control, name: "previewAssetId" }) ?? ""
  const posterAssetId =
    useWatch({ control: form.control, name: "posterAssetId" }) ?? ""
  const modelId = useWatch({ control: form.control, name: "modelId" }) ?? ""
  const accessLevel =
    useWatch({ control: form.control, name: "accessLevel" }) ?? "FREE"

  const selectedModel = models.find((model) => model.id === modelId)
  const capabilities = capabilitiesOf(selectedModel)
  const referenceVideoLimits = resolveReferenceVideoLimits(capabilities)
  const hasReferenceVideo = Boolean(capabilities.sourceVideoField && previewAssetId)

  const aspectRatioOptions =
    capabilities.aspectRatios && capabilities.aspectRatios.length > 0
      ? capabilities.aspectRatios
      : DEFAULT_ASPECT_RATIOS
  const durationOptions = (() => {
    const numeric = (capabilities.durations ?? []).filter(
      (value): value is number =>
        typeof value === "number" && Number.isFinite(value) && value > 0,
    )
    const options = numeric.length > 0 ? numeric : DEFAULT_DURATIONS
    return options.includes(durationSeconds)
      ? options
      : [...options, durationSeconds].sort((a, b) => a - b)
  })()
  const resolutionOptions = (() => {
    const options = capabilities.resolutions ?? []
    if (options.length === 0) return options
    return resolution && !options.includes(resolution)
      ? [...options, resolution]
      : options
  })()
  const uploading = isAnyUploadBusy(previewUpload, posterUpload)
  const isBusy = saving || activeUpload !== null || uploading

  const liveIssues = submitAttempted
    ? summarizeIssues(flattenFieldErrors(errors))
    : []
  const issueGroups = groupIssuesByStep(liveIssues)

  useEffect(() => {
    if (isEdit || slugTouched) return
    setValue("slug", name.trim() ? normalizeSlug(name) : "", {
      shouldValidate: false,
    })
  }, [isEdit, name, setValue, slugTouched])

  useEffect(() => {
    let cancelled = false

    Promise.all([
      api.admin.models.getAll({ status: "ACTIVE" }),
      api.providers.getCatalog(),
      api.admin.categories.getAll(),
    ])
      .then(([modelList, providerCatalog, categoryList]) => {
        if (cancelled) return
        setModels(modelList)
        setCatalog(providerCatalog)
        setCategories(categoryList)
        setModelsStatus("ready")
        // New templates start with no model selected. Editing an existing
        // template keeps its saved model untouched.
      })
      .catch((err) => {
        if (cancelled) return
        setModelsStatus("error")
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not load models or categories.",
        )
      })

    return () => {
      cancelled = true
    }
  }, [getValues, reloadKey, setValue])

  useEffect(() => {
    let cancelled = false

    const fetchPricing = async () => {
      if (!modelId) {
        setResolvedPricing(null)
        return
      }

      setPricingLoading(true)
      try {
        const result = await api.admin.templates.pricingPreview({
          modelId,
          accessLevel: (accessLevel ?? "FREE") as "FREE" | "PAID",
          settings: {
            duration: durationSeconds,
            resolution: resolution || undefined,
            audio: undefined,
            aspectRatio: aspectRatio || undefined,
            hasReferenceVideo,
            referenceVideoDurationSec:
              hasReferenceVideo && referenceVideoDurationSec &&
              referenceVideoDurationSec > 0
                ? referenceVideoDurationSec
                : undefined,
          },
        })

        if (cancelled) return

        if (result.status === "CONFIGURED") {
          setResolvedPricing({
            providerCostUsd: result.providerCostUsd ?? 0,
            customerPriceUsd: result.customerPriceUsd ?? 0,
            creditsPerGeneration: result.creditsPerGeneration ?? 0,
            creditConversion: result.creditConversion ?? 100,
            status: result.status,
            markupPercent: result.markupPercent ?? 0,
          })
        } else {
          setResolvedPricing({
            providerCostUsd: 0,
            customerPriceUsd: 0,
            creditsPerGeneration: 0,
            creditConversion: 100,
            status: "PRICING_NOT_CONFIGURED",
            markupPercent: 0,
          })
        }
      } catch {
        if (cancelled) return
        setResolvedPricing(null)
      } finally {
        if (!cancelled) setPricingLoading(false)
      }
    }

    void fetchPricing()

    return () => {
      cancelled = true
    }
  }, [
    modelId,
    accessLevel,
    durationSeconds,
    resolution,
    aspectRatio,
    hasReferenceVideo,
    referenceVideoDurationSec,
    api,
  ])

  // Re-check the entered duration when the selected model's limits change.
  // Depend on the model id, not on `referenceVideoLimits`: that value is a new
  // object every render, which would re-run this effect endlessly.
  useEffect(() => {
    if (getValues("referenceVideoDurationSec") !== undefined) {
      void trigger("referenceVideoDurationSec")
    }
  }, [getValues, modelId, trigger])

  useEffect(() => {
    let cancelled = false

    if (previewAssetId) {
      api.admin.assets
        .getById(previewAssetId)
        .then((asset) => {
          if (!cancelled) {
            setPreviewUrl(asset.publicUrl ?? asset.storageKey)
          }
        })
        .catch(() => {
          if (!cancelled) setPreviewUrl(previewAssetId)
        })
    }

    if (posterAssetId) {
      api.admin.assets
        .getById(posterAssetId)
        .then((asset) => {
          if (!cancelled) {
            setPosterUrl(asset.publicUrl ?? asset.storageKey)
          }
        })
        .catch(() => {
          if (!cancelled) setPosterUrl(posterAssetId)
        })
    }

    return () => {
      cancelled = true
    }
  }, [posterAssetId, previewAssetId])

  useEffect(() => {
    if (!activeUpload) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        uploadAbortRef.current?.abort()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [activeUpload])

  const normalizedInputs = inputs.map((input) => ({
    key: input.key,
    type: input.type,
    mapsTo: input.mapsTo,
    slot: input.slot,
  }))
  const sampleValues = Object.fromEntries(
    inputs
      .filter((input) => input.type !== "IMAGE")
      .map((input) => {
        const defaultValue = inputDefaultValue(input)
        return [
          input.key,
          defaultValue !== undefined && defaultValue !== null
            ? String(defaultValue)
            : input.label || input.key,
        ]
      }),
  )
  const compiled = compilePrompt({
    template: promptTemplate,
    values: sampleValues,
    inputs: normalizedInputs,
    capabilities,
  })

  const handleModelChange = (id: string) => {
    setValue("modelId", id, { shouldValidate: true })
    const model = models.find((item) => item.id === id)
    if (!model) return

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

    const currentResolution = getValues("resolution")
    if (
      caps.resolutions?.length &&
      currentResolution &&
      !caps.resolutions.includes(currentResolution)
    ) {
      setValue("resolution", caps.resolutions[0])
    }
  }

  const handleInvalid = (formErrors: FieldErrors<FormData>) => {
    setSubmitAttempted(true)
    setError("Please fix the highlighted fields before saving.")
    const issues = summarizeIssues(flattenFieldErrors(formErrors))
    if (issues[0]) {
      requestAnimationFrame(() => focusField(issues[0].path))
    }
  }

  const applyServerIssues = (
    err: ApiError,
    formInputs: Array<{ key: string }>,
  ) => {
    if (err.issues.length === 0) return

    setSubmitAttempted(true)
    const mapped = err.issues.map((issue) => ({
      path: fieldPathForServerIssue(issue.path, formInputs),
      message: issue.message,
    }))

    for (const issue of mapped) {
      setFieldError(issue.path as Parameters<typeof setFieldError>[0], {
        type: "server",
        message: issue.message,
      })
    }

    requestAnimationFrame(() => focusField(mapped[0].path))
  }

  const handleSubmitForm = async (data: FormData) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    setSubmitAttempted(false)

    const formInputs = data.inputs ?? []
    const formattedInputs = formInputs.map((input, index) => {
      const config = input.config ?? {}
      const options =
        input.type === "SELECT"
          ? String(config.options ?? "")
              .split(",")
              .map((value) => value.trim())
              .filter(Boolean)
          : undefined

      return {
        key: input.key,
        label: input.label || input.key,
        type: input.type,
        required: input.required ?? true,
        helpText: input.helpText,
        sortOrder: index,
        config: options ? { ...config, options } : config,
        mapsTo: String(input.mapsTo ?? "PROMPT_TEXT").toUpperCase() as
          CreateTemplateInput["inputs"][number]["mapsTo"],
        slot: input.slot,
        promptHint: input.promptHint,
      }
    })

    const payload = {
      name: data.name,
      slug: data.slug,
      description: data.description || undefined,
      categoryId: data.categoryId || undefined,
      modelId: data.modelId,
      aspectRatio: data.aspectRatio,
      durationSeconds: data.durationSeconds,
      referenceVideoDurationSec: data.referenceVideoDurationSec || undefined,
      resolution: data.resolution || undefined,
      accessLevel: data.accessLevel ?? "FREE",
      creditTier: "STANDARD" as "LITE" | "STANDARD" | "PREMIUM" | "ULTRA",
      promptTemplate: data.promptTemplate,
      negativePrompt: data.negativePrompt || undefined,
      previewAssetId: data.previewAssetId || undefined,
      posterAssetId: data.posterAssetId || undefined,
      publishImmediately: data.publishImmediately ?? false,
      inputs: formattedInputs,
    }

    try {
      if (isEdit && template?.id) {
        await api.admin.templates.update(template.id, payload)
      } else {
        await api.admin.templates.create(payload)
      }

      router.push("/admin/templates")
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409 && err.suggestion && !isEdit) {
          setValue("slug", err.suggestion, { shouldValidate: true })
          setSlugTouched(true)
          setFieldError("slug", {
            type: "server",
            message: err.message,
          })
          setSubmitAttempted(true)
          requestAnimationFrame(() => focusField("slug"))
        }
        applyServerIssues(err, formInputs)
        setError(err.message)
      } else {
        setError(
          err instanceof Error
            ? err.message
            : "Could not connect to the API to save the template.",
        )
      }
    } finally {
      setSaving(false)
    }
  }

  const handleUpload = async (target: UploadTarget, file?: File) => {
    if (!file || activeUpload) return

    if (target === "preview" && !modelId) {
      setNotice("Select a model before uploading a reference video.")
      return
    }

    let metadata: VideoMetadata | null = null
    if (target === "preview") {
      metadata = await readVideoMetadata(file)
      const format =
        (["mp4", "mov", "mkv", "webm"] as const).find((candidate) =>
          file.name.toLowerCase().endsWith(`.${candidate}`),
        ) ?? null
      const issues = validateReferenceVideoMetadata(referenceVideoLimits, {
        durationSec: metadata.durationSec,
        width: metadata.width,
        height: metadata.height,
        aspectRatio: metadata.aspectRatio,
        format,
        mimeType: file.type,
        size: file.size,
      })
      if (issues.length > 0) {
        setNotice(issues[0].message)
        return
      }
    }

    const controller = new AbortController()
    uploadAbortRef.current = controller
    setActiveUpload(target)
    setError(null)
    setNotice(null)

    const dispatch = target === "preview" ? dispatchPreview : dispatchPoster
    dispatch({ type: "start", fileName: file.name })

    if (target === "preview") setDetectedPreviewAspectRatio(null)

    try {
      const result = await uploadAdminAsset(
        file,
        target === "poster" ? "poster" : "preview_video",
        {
          signal: controller.signal,
          onProgress: ({ percent }) =>
            dispatch({ type: "progress", progress: percent }),
        },
      )

      dispatch({
        type: "done",
        assetId: result.assetId,
        previewUrl: result.previewUrl,
      })
      if (target === "poster") {
        setValue("posterAssetId", result.assetId, { shouldValidate: true })
        setPosterUrl(result.previewUrl)
      } else {
        setValue("previewAssetId", result.assetId, { shouldValidate: true })
        setPreviewUrl(result.previewUrl)

        if (metadata) {
          if (metadata.aspectRatio) {
            setDetectedPreviewAspectRatio(metadata.aspectRatio)
          }
          const seconds = metadata.durationSec
          if (seconds === null) {
            setNotice(
              "Couldn't read the video duration. Enter the reference duration manually.",
            )
          } else {
            setValue("referenceVideoDurationSec", seconds, {
              shouldValidate: true,
              shouldDirty: true,
            })
            setNotice(
              `Reference duration set from the uploaded video (${seconds}s). Adjust it if needed.`,
            )
          }
        }
      }
    } catch (err) {
      if (isAbortError(err)) {
        dispatch({ type: "reset" })
        setNotice("Upload cancelled.")
      } else {
        dispatch({
          type: "fail",
          error:
            err instanceof Error
              ? err.message
              : "Upload failed. Please try again.",
        })
      }
    } finally {
      uploadAbortRef.current = null
      setActiveUpload(null)
    }
  }

  const autoDetectPlaceholders = () => {
    const value = form.getValues("promptTemplate") ?? ""
    const extracted = extractPlaceholders(value)

    if (extracted.issues.length > 0) {
      setNotice(extracted.issues[0].message)
    }

    if (extracted.text.length === 0 && extracted.images.length === 0) {
      setNotice("No {{placeholders}} or @image_keys found in the prompt template.")
      return
    }

    const existing = form.getValues("inputs") ?? []
    const keep = existing.filter((input) => {
      const mapsTo = String(input.mapsTo ?? "").toUpperCase()
      return (
        mapsTo === "START_FRAME" ||
        mapsTo === "END_FRAME" ||
        mapsTo === "MODEL_PARAM" ||
        extracted.keys.includes(input.key)
      )
    })

    const byKey = new Map(keep.map((input) => [input.key, input]))
    const ordered: FormInput[] = []

    for (const placeholder of extracted.text) {
      ordered.push(
        byKey.get(placeholder.key) ?? {
          key: placeholder.key,
          label: titleFromKey(placeholder.key),
          type: "TEXT",
          required: true,
          sortOrder: ordered.length,
          mapsTo: "PROMPT_TEXT",
          promptHint: placeholder.key,
          helpText: `Value for ${placeholder.key}`,
        },
      )
    }

    extracted.images.forEach((placeholder, index) => {
      const existingInput = byKey.get(placeholder.key)
      ordered.push(
        existingInput ?? {
          key: placeholder.key,
          label: titleFromKey(placeholder.key),
          type: "IMAGE",
          required: true,
          sortOrder: ordered.length,
          mapsTo: "REFERENCE_IMAGE",
          slot: index,
          promptHint: placeholder.key,
          helpText: `Reference image for ${placeholder.key}`,
        },
      )
    })

    setValue(
      "inputs",
      ordered.map((input, index) => ({ ...input, sortOrder: index })),
      { shouldValidate: true },
    )
    setNotice(
      `Detected ${extracted.text.length} text and ${extracted.images.length} image placeholder(s).`,
    )
  }

  const addPlaceholder = () => {
    const existing = form.getValues("inputs") ?? []
    const keys = new Set(existing.map((input) => input.key))
    let index = existing.length + 1
    while (keys.has(`variable_${index}`)) index += 1
    const key = `variable_${index}`

    setValue(
      "inputs",
      [
        ...existing,
        {
          key,
          label: titleFromKey(key),
          type: "TEXT",
          required: true,
          sortOrder: existing.length,
          mapsTo: "PROMPT_TEXT",
          promptHint: key,
          helpText: `Value for ${key}`,
        },
      ],
      { shouldValidate: true },
    )

    const prompt = form.getValues("promptTemplate") ?? ""
    if (!prompt.includes(`{{${key}}}`)) {
      setValue("promptTemplate", `${prompt} {{${key}}}`.trim(), {
        shouldValidate: true,
      })
    }
  }

  const removePlaceholder = (key: string) => {
    setValue(
      "inputs",
      (form.getValues("inputs") ?? []).filter((input) => input.key !== key),
      { shouldValidate: true },
    )
  }

  const pickerItems = buildModelPickerItems({
    models,
    prices: catalog.prices,
    enabledProviders: catalog.enabledProviders,
    durationSeconds,
    modeFilter,
  })
  const groupedPickerItems = groupModelPickerItems(pickerItems)
  const selectedPickerItem = pickerItems.find((item) => item.id === modelId)

  // An existing (possibly published) template keeps its saved model even if
  // that provider is now disabled. We never rewrite a published template.
  const currentModelItem: ModelPickerItem | null =
    isEdit && modelId && !selectedPickerItem
      ? {
          id: modelId,
          provider: selectedModel?.providerKey ?? "FAL",
          providerLabel: providerLabel(selectedModel?.providerKey ?? "FAL"),
          modelId: selectedModel?.modelId ?? modelId,
          displayName: selectedModel?.displayName ?? "Current template model",
          mode: capabilities.mode ?? "TEXT_TO_VIDEO",
          pricePerSecondMicros: null,
          estimatedCostMicros: null,
          audioSupported: false,
          maxDurationSec: null,
          resolutions: capabilities.resolutions ?? [],
          status: "ENABLED",
        }
      : null

  const pickerGroups = currentModelItem
    ? [
        ...groupedPickerItems,
        {
          provider: currentModelItem.provider,
          label: `${currentModelItem.providerLabel} (current)`,
          models: [currentModelItem],
        },
      ]
    : groupedPickerItems

  const modeFilterOptions: Array<{ value: string; label: string }> = [
    { value: "ALL", label: "All modes" },
    ...(["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "VIDEO_TO_VIDEO", "REFERENCE_TO_VIDEO"] as TemplateMode[]).map(
      (value) => ({ value, label: value.replaceAll("_", " ").toLowerCase() }),
    ),
  ]

  const uploadError = previewUpload.error ?? posterUpload.error
  const overlayProgress =
    activeUpload === "poster" ? posterUpload.progress : previewUpload.progress

  const slugField = register("slug")

  return (
    <div className="space-y-8 pb-24">

      {error && <p className="text-xs text-red-400">{error}</p>}

      <form
        onSubmit={handleSubmit(handleSubmitForm, handleInvalid)}
        noValidate
        className="flex flex-col gap-[var(--spacing-section)]"
      >
        <StepCard
          step={1}
          id="step-1"
          title="Template Info & Reference Media"
          description="Provide identification and the video showcase shown to users in the recreation gallery."
          issues={liveIssues.filter((issue) => issue.step === 1)}
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-2">
              <Field label="Template Name" required error={errors.name?.message}>
                <input
                  {...register("name")}
                  type="text"
                  placeholder="Ocean Wave Cinematic"
                  aria-invalid={Boolean(errors.name)}
                  className="input"
                />
              </Field>

              <Field label="URL Slug" required error={errors.slug?.message}>
                <div className="flex gap-2">
                  <input
                    {...slugField}
                    type="text"
                    placeholder="ocean-wave-cinematic"
                    readOnly={slugLocked}
                    aria-invalid={Boolean(errors.slug)}
                    onChange={(event) => {
                      setSlugTouched(true)
                      void slugField.onChange(event)
                    }}
                    onBlur={(event) => {
                      slugField.onBlur(event)
                      const value = event.target.value.trim()
                      if (value) {
                        setValue("slug", normalizeSlug(value), {
                          shouldValidate: true,
                        })
                      }
                    }}
                    className="input font-mono"
                  />
                  {!slugLocked && (
                    <button
                      type="button"
                      onClick={() => {
                        setValue("slug", normalizeSlug(getValues("name")), {
                          shouldValidate: true,
                        })
                        setSlugTouched(true)
                      }}
                      className="shrink-0 rounded-xl border border-line-strong bg-surface-2 px-3 py-2 text-xs font-semibold text-accent transition-colors hover:border-accent/40"
                    >
                      From name
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-faint">
                  {slugLocked
                    ? "Slug is locked after the first publish."
                    : "Lowercase letters, numbers, and single hyphens."}
                </p>
              </Field>

              <Field label="Description" className="sm:col-span-2">
                <input
                  {...register("description")}
                  type="text"
                  placeholder="Cinematic ocean wave video with dynamic lighting and camera motion."
                  className="input"
                />
              </Field>

              <Field label="Category">
                <select {...register("categoryId")} className="input">
                  <option value="">No category</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Reference Video"
                error={previewUpload.error ?? undefined}
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={previewUrl}
                    readOnly
                    placeholder="Upload a video"
                    className="input min-w-0 flex-1 font-mono text-xs"
                  />
                  <label
                    className={`inline-flex shrink-0 items-center rounded-xl border border-line-strong bg-surface-2 px-4 py-2.5 text-xs font-semibold text-accent transition-colors ${
                      isBusy || !modelId
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer hover:border-accent/40"
                    }`}
                    onClick={(event) => {
                      if (!modelId) {
                        event.preventDefault()
                        setNotice(
                          "Select a model before uploading a reference video.",
                        )
                      }
                    }}
                  >
                    {previewUpload.status === "uploading"
                      ? `${previewUpload.progress}%`
                      : previewUpload.status === "done"
                        ? "Replace"
                        : "Upload"}
                    <input
                      type="file"
                      accept={
                        referenceVideoLimits
                          ? referenceVideoAccept(referenceVideoLimits)
                          : "video/mp4,video/webm,video/quicktime"
                      }
                      className="hidden"
                      disabled={isBusy || !modelId}
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ""
                        void handleUpload("preview", file)
                      }}
                    />
                  </label>
                </div>
                <input type="hidden" {...register("previewAssetId")} />
                <span className="text-[10px] text-muted">
                  {modelId
                    ? referenceVideoLimits
                      ? `Model requirements: ${describeReferenceVideoLimits(referenceVideoLimits)}`
                      : "No reference-video limits are published for this model."
                    : "Select a model to see reference-video requirements."}
                </span>
              </Field>

              <Field label="Poster Image" error={posterUpload.error ?? undefined}>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={posterUrl}
                    readOnly
                    placeholder="Upload an image"
                    className="input min-w-0 flex-1 font-mono text-xs"
                  />
                  <label
                    className={`inline-flex shrink-0 items-center rounded-xl border border-line-strong bg-surface-2 px-4 py-2.5 text-xs font-semibold text-accent transition-colors ${
                      isBusy
                        ? "cursor-not-allowed opacity-50"
                        : "cursor-pointer hover:border-accent/40"
                    }`}
                  >
                    {posterUpload.status === "uploading"
                      ? `${posterUpload.progress}%`
                      : posterUpload.status === "done"
                        ? "Replace"
                        : "Upload"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="hidden"
                      disabled={isBusy}
                      onChange={(event) => {
                        const file = event.target.files?.[0]
                        event.target.value = ""
                        void handleUpload("poster", file)
                      }}
                    />
                  </label>
                </div>
                <input type="hidden" {...register("posterAssetId")} />
              </Field>

              <Field
                label="Reference video duration"
                error={errors.referenceVideoDurationSec?.message}
              >
                <div className="flex gap-2">
                  <input
                    type="number"
                    min={referenceVideoLimits?.minDurationSec ?? 1}
                    max={referenceVideoLimits?.maxDurationSec}
                    step={1}
                    readOnly={!editingReferenceDuration}
                    placeholder="Set from uploaded video"
                    className="input min-w-0 flex-1 read-only:text-muted"
                    {...register("referenceVideoDurationSec", {
                      setValueAs: (value) =>
                        value === "" || value === null || value === undefined
                          ? undefined
                          : Number(value),
                      validate: (value) => {
                        const issue = validateReferenceVideoMetadata(
                          referenceVideoLimits,
                          { durationSec: value ?? null },
                        )[0]
                        return issue ? issue.message : true
                      },
                    })}
                    onKeyUp={() => {
                      void trigger("referenceVideoDurationSec")
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEditingReferenceDuration((current) => !current)
                    }
                    className="shrink-0 rounded-xl border border-line-strong bg-surface-2 px-3 py-2 text-xs font-semibold text-accent transition-colors hover:border-accent/40"
                  >
                    {editingReferenceDuration ? "Done" : "Edit"}
                  </button>
                </div>
                <span className="text-[10px] text-muted">
                  Filled automatically from the uploaded reference video.
                </span>
              </Field>

              {uploadError && (
                <p className="text-xs text-red-400 sm:col-span-2">
                  {uploadError}
                </p>
              )}
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-base p-4">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                Reference Video Preview
              </p>
              <div className="relative aspect-[9/16] w-36 overflow-hidden rounded-xl border border-line bg-surface shadow-md">
                {previewUrl ? (
                  <video
                    src={previewUrl}
                    poster={posterUrl || undefined}
                    controls
                    muted
                    loop
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center px-3 text-center text-[11px] text-faint">
                    Upload a reference video to preview it.
                  </div>
                )}
              </div>
              <p className="mt-2 text-center text-[11px] text-faint">
                Aspect ratio: {detectedPreviewAspectRatio ?? "—"} · {referenceVideoDurationSec ? `${referenceVideoDurationSec}s` : "—"}
              </p>
            </div>
          </div>
        </StepCard>

        <StepCard
          step={2}
          id="step-2"
          title="AI Provider & Generation Engine"
          description="Choose an active model. Supported options come from its capabilities."
          issues={liveIssues.filter((issue) => issue.step === 2)}
        >
          {modelsStatus === "error" ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4">
              <p className="text-sm text-red-300">
                {error ?? "Could not load models or categories."}
              </p>
              <button
                type="button"
                onClick={() => {
                  setModelsStatus("loading")
                  setReloadKey((value) => value + 1)
                }}
                className="mt-3 rounded-full border border-line-strong px-4 py-2 text-xs font-semibold text-foreground"
              >
                Retry
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Template mode">
                <select
                  aria-label="Template mode"
                  value={modeFilter}
                  onChange={(event) => setModeFilter(event.target.value)}
                  className="input"
                >
                  {modeFilterOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>

              <Field
                label="Model"
                className="sm:col-span-2"
                error={errors.modelId?.message}
              >
                <select
                  {...register("modelId")}
                  value={modelId}
                  onChange={(event) => handleModelChange(event.target.value)}
                  disabled={modelsStatus === "loading"}
                  aria-invalid={Boolean(errors.modelId)}
                  className="input disabled:opacity-60"
                >
                  {modelsStatus === "loading" ? (
                    <option value="">Loading models...</option>
                  ) : (
                    <>
                      <option value="">Select a model</option>
                      {pickerGroups.length === 0 ? (
                        <option value="" disabled>
                          No active models are available for this mode
                        </option>
                      ) : (
                        pickerGroups.map((group) => (
                          <optgroup key={`${group.provider}-${group.label}`} label={group.label}>
                            {group.models.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.displayName} ({item.modelId}) — {item.providerLabel} •{" "}
                                {item.mode} • {item.pricePerSecondMicros === null
                                  ? "no per-second price"
                                  : `${formatMicros(item.pricePerSecondMicros)}/s`} • est{" "}
                                {formatMicros(item.estimatedCostMicros)} • audio{" "}
                                {item.audioSupported ? "yes" : "no"} • max{" "}
                                {item.maxDurationSec ?? "—"}s •{" "}
                                {item.resolutions.join(",") || "any resolution"} • Active
                              </option>
                            ))}
                          </optgroup>
                        ))
                      )}
                    </>
                  )}
                </select>
              </Field>

              {selectedPickerItem && (
                <div className="rounded-xl border border-line bg-surface-2/40 p-4 sm:col-span-2 lg:col-span-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-foreground">
                      {selectedPickerItem.displayName}
                    </p>
                    <span className="rounded-full border border-accent/30 bg-accent/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-accent">
                      {selectedPickerItem.status}
                    </span>
                    <span className="rounded-full border border-line-strong px-2 py-0.5 font-mono text-[10px] text-muted">
                      {selectedPickerItem.providerLabel}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] text-muted sm:grid-cols-4">
                    <p>Mode: {selectedPickerItem.mode}</p>
                    <p>
                      Price/s: {formatMicros(selectedPickerItem.pricePerSecondMicros)}
                    </p>
                    <p>
                      Est. cost: {formatMicros(selectedPickerItem.estimatedCostMicros)}
                    </p>
                    <p>Audio: {selectedPickerItem.audioSupported ? "yes" : "no"}</p>
                    <p>Max duration: {selectedPickerItem.maxDurationSec ?? "—"}s</p>
                    <p>
                      Resolutions: {selectedPickerItem.resolutions.join(", ") || "—"}
                    </p>
                  </div>
                </div>
              )}

              <Field label="Aspect Ratio">
                <select {...register("aspectRatio")} className="input">
                  {aspectRatioOptions.map((ratio) => (
                    <option key={ratio} value={ratio}>
                      {ratio}
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Duration (Output)">
                <select
                  {...register("durationSeconds", { valueAsNumber: true })}
                  className="input"
                >
                  {durationOptions.map((duration) => (
                    <option key={duration} value={duration}>
                      {duration} seconds
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-muted">
                  The duration of the video to be generated.
                </span>
              </Field>

              {resolutionOptions.length > 0 && (
                <Field label="Resolution">
                  <select {...register("resolution")} className="input">
                    {resolutionOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
              )}

              <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-line bg-base/60 p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  Reference image capability
                </p>
                <p className="mt-1 text-xs text-muted">
                  {capabilities.referenceSyntax
                    ? `Use @key in the prompt. This model supports up to ${capabilities.maxReferenceImages ?? 0} reference image(s), emitted as ${capabilities.referenceSyntax.token}.`
                    : "This model does not document a prompt token for reference images. Use text placeholders only."}
                </p>
                <p className="mt-1 text-[10px] text-muted">
                  {describeReferenceImageLimits(resolveReferenceImageLimits(capabilities))}
                </p>
              </div>

              <div className="sm:col-span-2 lg:col-span-4 rounded-xl border border-line bg-base/60 p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
                  Pricing &amp; Credits
                </p>
                <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase tracking-wider text-muted">Access level</label>
                    <select
                      {...register("accessLevel")}
                      className="input text-xs"
                    >
                      <option value="FREE">FREE</option>
                      <option value="PAID">PAID</option>
                    </select>
                    <p className="text-[9px] text-faint">
                      FREE generations cost 0 credits; PAID require a price.
                    </p>
                  </div>
                </div>
                {/* <div className="mt-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted">
                    Resolved cost per generation
                  </p>
                  {pricingLoading ? (
                    <p className="text-xs text-faint">Calculating pricing…</p>
                  ) : resolvedPricing ? (
                    <>
                      <p className="text-xs text-faint">Provider cost:</p>
                      <p className="font-mono text-sm text-foreground">
                        ${resolvedPricing.providerCostUsd.toFixed(4)}
                      </p>
                      {accessLevel === "PAID" ? (
                        <>
                          <p className="text-xs text-faint">Customer price:</p>
                          <p className="font-mono text-sm text-foreground">
                            ${resolvedPricing.customerPriceUsd.toFixed(4)}
                          </p>
                          <p className="text-xs text-faint">Credits per generation:</p>
                          <p className="font-mono text-sm font-semibold text-accent">
                            {resolvedPricing.creditsPerGeneration} credits
                          </p>
                          <p className="text-xs text-faint">Credit conversion:</p>
                          <p className="font-mono text-sm text-muted">
                            {resolvedPricing.creditConversion} credits = $1
                          </p>
                          <p className="text-xs text-faint">Markup:</p>
                          <p className="font-mono text-sm text-muted">
                            {resolvedPricing.markupPercent}%
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-xs text-faint">Credits per generation:</p>
                          <p className="font-mono text-sm font-semibold text-accent">
                            0 credits (FREE)
                          </p>
                          <p className="text-xs text-faint">Provider cost shown above; user pays 0 credits.</p>
                        </>
                      )}
                    </>
                  ) : (
                    <p className="text-xs text-faint">
                      Select a model to see pricing.
                    </p>
                  )}
                </div> */}


<div className="mt-4 rounded-xl border border-line bg-base/60 p-4">
  <div className="flex items-center justify-between gap-2">
    <p className="font-mono text-[10px] uppercase tracking-wider text-muted">
      Generation Cost
    </p>
    {resolvedPricing && !pricingLoading && (
      <span className="rounded-full border border-line bg-surface px-2 py-1 text-[10px] text-accent">
        Pricing resolved
      </span>
    )}
  </div>

  <p className="mt-1 text-xs text-muted">
    Estimated cost and customer pricing per generation.
  </p>

  {pricingLoading ? (
    <p className="mt-4 text-xs text-faint">
      Calculating pricing…
    </p>
  ) : resolvedPricing ? (
    <div className="mt-4 space-y-3">
      {/* Cost comparison */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-line bg-surface/70 p-3">
          <p className="text-[10px] uppercase tracking-wider text-muted">
            Provider cost
          </p>
          <p className="mt-1 font-mono text-lg font-semibold text-foreground">
            ${resolvedPricing.providerCostUsd.toFixed(4)}
          </p>
          <p className="text-[10px] text-faint">
            Your actual cost
          </p>
        </div>


<div className="rounded-lg border border-line bg-surface/70 p-3">
  <div className="flex items-center justify-between gap-2">
    <p className="text-[10px] uppercase tracking-wider text-muted">
      Customer price
    </p>
    <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-500">
      +{resolvedPricing.markupPercent}% markup
    </span>
  </div>

  <p className="mt-1 font-mono text-lg font-semibold text-foreground">
    ${resolvedPricing.customerPriceUsd.toFixed(4)}
  </p>

  <p className="mt-1 text-[10px] text-muted">
    ${resolvedPricing.providerCostUsd.toFixed(4)} provider cost
    {" + "}
    {resolvedPricing.markupPercent}% markup
  </p>
</div>

      </div>

      {/* Credits */}
      <div className="rounded-lg border border-line bg-surface/70 p-3">
        <p className="text-[10px] uppercase tracking-wider text-muted">
          Credits per generation
        </p>

        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-bold text-accent">
            {accessLevel === "PAID"
              ? resolvedPricing.creditsPerGeneration
              : 0}
          </span>
          <span className="text-xs text-muted">
            credits
          </span>

          {accessLevel !== "PAID" && (
            <span className="ml-auto rounded-full bg-surface px-2 py-1 text-[10px] text-accent">
              FREE
            </span>
          )}
        </div>
      </div>

      {/* Pricing details */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <div>
          <p className="text-[10px] text-muted">
            Credit conversion
          </p>
          <p className="font-mono text-xs text-foreground">
            {resolvedPricing.creditConversion} credits = $1
          </p>
        </div>

        {accessLevel === "PAID" && (
          <div className="text-right">
            <p className="text-[10px] text-muted">
              Markup
            </p>
            <p className="font-mono text-xs text-foreground">
              {resolvedPricing.markupPercent}%
            </p>
          </div>
        )}
      </div>

      {accessLevel !== "PAID" && (
        <p className="text-[10px] text-muted">
          The provider cost is incurred by your platform.
          This generation is free for the user.
        </p>
      )}
    </div>
  ) : (
    <p className="mt-4 text-xs text-faint">
      Select a model to see pricing.
    </p>
  )}
</div>

              </div>
            </div>
          )}
        </StepCard>

        <StepCard
          step={3}
          id="step-3"
          title="Prompt Template & Placeholders"
          description="Use {{key}} for text inputs and @key for reference images. Model tokens such as @Image1 are generated automatically."
          issues={liveIssues.filter((issue) => issue.step === 3)}
        >
          <div className="flex flex-col gap-4">
            <Field
              label="Prompt Template"
              required
              error={errors.promptTemplate?.message}
            >
              <textarea
                {...register("promptTemplate")}
                rows={4}
                aria-invalid={Boolean(errors.promptTemplate)}
                className="input min-h-28 font-mono leading-relaxed"
                placeholder="Cinematic shot of {{subject}} in {{environment}} with @hero..."
              />
            </Field>

            <Field label="Negative Prompt" error={errors.negativePrompt?.message}>
              <textarea
                {...register("negativePrompt")}
                rows={2}
                className="input font-mono text-xs"
                placeholder="blurry, distorted, low quality..."
              />
            </Field>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={autoDetectPlaceholders}
                className="rounded-full border border-line-strong bg-base px-4 py-2 text-xs font-semibold text-accent transition-colors hover:border-accent/40 hover:bg-surface-2"
              >
                Auto-detect placeholders
              </button>
              <button
                type="button"
                onClick={addPlaceholder}
                className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface-2 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:border-accent/40"
              >
                <span>+</span> Add variable
              </button>
              {notice && <p className="text-xs text-cyan">{notice}</p>}
            </div>
          </div>

          <div className="mt-8 border-t border-line pt-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-foreground">
                Configured Inputs ({inputs.length})
              </h3>
            </div>

            {inputs.length === 0 ? (
              <p className="text-xs text-faint">
                No variables configured. Click &quot;Auto-detect&quot; or
                &quot;Add variable&quot;.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                {inputs.map((input, index) => (
                  <div
                    key={`${input.key}-${index}`}
                    className="flex flex-col gap-3 rounded-xl border border-line bg-base p-4 sm:p-5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-accent">
                          {input.type === "IMAGE"
                            ? `@${input.key}`
                            : `{{${input.key}}}`}
                        </span>
                        <span className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[10px] uppercase text-muted">
                          {input.type}
                        </span>
                        <span className="font-mono text-[10px] uppercase text-faint">
                          {input.required ? "Required" : "Optional"}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => removePlaceholder(input.key)}
                        className="text-xs text-muted transition-colors hover:text-red-400"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Field
                        label="Key"
                        error={errors.inputs?.[index]?.key?.message}
                      >
                        <input
                          type="text"
                          {...register(`inputs.${index}.key`)}
                          aria-invalid={Boolean(errors.inputs?.[index]?.key)}
                          className="input font-mono text-xs"
                        />
                      </Field>

                      <Field
                        label="User label"
                        error={errors.inputs?.[index]?.label?.message}
                      >
                        <input
                          {...register(`inputs.${index}.label`)}
                          type="text"
                          className="input text-xs"
                        />
                      </Field>

                      <Field label="Input type">
                        <select
                          value={input.type}
                          onChange={(event) => {
                            const type = event.target.value as FormInput["type"]
                            setValue(`inputs.${index}.type`, type, {
                              shouldValidate: true,
                            })
                            const mapsTo = String(
                              getValues(`inputs.${index}.mapsTo`) ?? "",
                            ).toUpperCase()
                            if (type === "IMAGE" && mapsTo === "PROMPT_TEXT") {
                              setValue(
                                `inputs.${index}.mapsTo`,
                                "REFERENCE_IMAGE",
                              )
                            }
                            if (type !== "IMAGE" && mapsTo === "REFERENCE_IMAGE") {
                              setValue(`inputs.${index}.mapsTo`, "PROMPT_TEXT")
                            }
                            if (type === "IMAGE") {
                              setValue(
                                `inputs.${index}.config.defaultValue`,
                                undefined,
                              )
                              setValue(
                                `inputs.${index}.config.placeholder`,
                                undefined,
                              )
                            }
                          }}
                          className="input text-xs"
                        >
                          <option value="TEXT">Text prompt</option>
                          <option value="IMAGE">Image</option>
                          <option value="SELECT">Dropdown select</option>
                          <option value="NUMBER">Number slider</option>
                          <option value="TOGGLE">Toggle switch</option>
                        </select>
                      </Field>

                      <Field label="Maps to">
                        <select
                          value={input.mapsTo ?? "PROMPT_TEXT"}
                          onChange={(event) =>
                            setValue(
                              `inputs.${index}.mapsTo`,
                              event.target.value as FormInput["mapsTo"],
                              { shouldValidate: true },
                            )
                          }
                          className="input text-xs"
                        >
                          <option value="PROMPT_TEXT">Prompt text</option>
                          <option value="REFERENCE_IMAGE">Reference image</option>
                          <option value="START_FRAME">Start frame</option>
                          <option value="END_FRAME">End frame</option>
                          <option value="MODEL_PARAM">Model parameter</option>
                        </select>
                      </Field>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field
                        label="Help text"
                        error={errors.inputs?.[index]?.helpText?.message}
                      >
                        <input
                          {...register(`inputs.${index}.helpText`)}
                          type="text"
                          placeholder="Shown under the field for users"
                          className="input text-xs"
                        />
                      </Field>

                      {input.type !== "IMAGE" && (
                        <Field label="Placeholder">
                          <input
                            {...register(`inputs.${index}.config.placeholder`)}
                            type="text"
                            placeholder="Short example shown inside the field"
                            className="input text-xs"
                          />
                        </Field>
                      )}
                    </div>

                    {input.type !== "IMAGE" && (
                      <Field
                        label="Default value"
                        error={
                          errors.inputs?.[index]?.config?.defaultValue
                            ?.message as string | undefined
                        }
                      >
                        {input.type === "SELECT" ? (
                          <select
                            {...register(`inputs.${index}.config.defaultValue`, {
                              setValueAs: (value) =>
                                value === "" ? undefined : value,
                            })}
                            className="input text-xs"
                          >
                            <option value="">No default</option>
                            {normalizeInputOptions(input.config?.options).map(
                              (option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ),
                            )}
                          </select>
                        ) : input.type === "NUMBER" ? (
                          <input
                            {...register(`inputs.${index}.config.defaultValue`, {
                              setValueAs: (value) =>
                                value === "" ? undefined : Number(value),
                            })}
                            type="number"
                            step="any"
                            className="input text-xs"
                          />
                        ) : input.type === "TOGGLE" ? (
                          <select
                            {...register(`inputs.${index}.config.defaultValue`, {
                              setValueAs: (value) =>
                                value === ""
                                  ? undefined
                                  : value === "true",
                            })}
                            className="input text-xs"
                          >
                            <option value="">No default</option>
                            <option value="true">On</option>
                            <option value="false">Off</option>
                          </select>
                        ) : (
                          <input
                            {...register(`inputs.${index}.config.defaultValue`, {
                              setValueAs: (value) =>
                                value === "" ? undefined : value,
                            })}
                            type="text"
                            placeholder="Example text users can edit"
                            className="input text-xs"
                          />
                        )}
                      </Field>
                    )}

                    {input.type === "IMAGE" && (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <Field
                          label="Reference slot (0-based)"
                          error={errors.inputs?.[index]?.slot?.message}
                        >
                          <input
                            type="number"
                            min={0}
                            {...register(`inputs.${index}.slot`, {
                              setValueAs: (value) =>
                                value === "" ? undefined : Number(value),
                            })}
                            className="input font-mono text-xs"
                          />
                        </Field>
                        <p className="self-end pb-2 text-[11px] text-faint">
                          {capabilities.referenceSyntax
                            ? `Emits ${capabilities.referenceSyntax.token.replace(
                                "{n}",
                                String(
                                  (capabilities.referenceSyntax.startIndex ?? 1) +
                                    (input.slot ?? 0),
                                ),
                              )}.`
                            : "This model has no documented image token."}
                        </p>
                      </div>
                    )}

                    {input.type === "SELECT" && (
                      <Field
                        label="Dropdown options (comma-separated)"
                        error={
                          errors.inputs?.[index]?.config?.options
                            ?.message as string | undefined
                        }
                      >
                        <input
                          type="text"
                          {...register(`inputs.${index}.config.options`)}
                          placeholder="calm wave, powerful storm, crystal ripple"
                          className="input text-xs"
                        />
                      </Field>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </StepCard>

        <StepCard
          step={4}
          id="step-4"
          title="Live Prompt Assembly Playground"
          description="Sample values are used for preview only; actual user values are neutralized before insertion."
          issues={liveIssues.filter((issue) => issue.step === 4)}
        >
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-line-strong bg-surface-2/40 p-5">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                Compiled prompt for{" "}
                {selectedModel?.modelId.split("/").pop() ?? "model"}
              </p>
              <p className="mt-3 whitespace-pre-wrap rounded-lg border border-line bg-base p-4 font-mono text-xs leading-relaxed text-foreground">
                {compiled.prompt || "Add a prompt to see the compiled output."}
              </p>
              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[11px] text-faint">
                <span>Tokens count: ~{Math.ceil(promptTemplate.length / 4)}</span>
                <span
                  className={
                    compiled.issues.length === 0 ? "text-cyan" : "text-amber-400"
                  }
                >
                  {compiled.issues.length === 0
                    ? "Syntax verified"
                    : `${compiled.issues.length} issue(s)`}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-line bg-base/60 p-5">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-muted">
                Prompt issues
              </p>
              {compiled.issues.length === 0 ? (
                <p className="mt-3 text-xs text-faint">
                  No binding issues detected.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-xs text-amber-300">
                  {compiled.issues.slice(0, 8).map((issue, index) => (
                    <li key={`${issue.code}-${issue.key ?? index}`}>
                      {issue.message}
                      {issue.hint && (
                        <span className="block text-[11px] text-faint">
                          {issue.hint}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </StepCard>

        <div className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-base/95 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6">
          {liveIssues.length > 0 && (
            <div
              role="alert"
              aria-live="assertive"
              className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 p-4"
            >
              <p className="text-sm font-semibold text-red-200">
                Fix {liveIssues.length} field
                {liveIssues.length === 1 ? "" : "s"} before saving
              </p>
              <div className="mt-2 space-y-2">
                {issueGroups.map((group) => (
                  <div key={group.step}>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-red-300">
                      Step {group.step}: {STEP_LABELS[group.step]}
                    </p>
                    <ul className="mt-1 space-y-1">
                      {group.issues.map((issue, index) => (
                        <li key={`${issue.path}-${index}`}>
                          <button
                            type="button"
                            onClick={() => focusField(issue.path)}
                            className="text-left text-xs text-red-200 underline decoration-red-400/40 underline-offset-2 hover:text-white"
                          >
                            {issue.message}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            {!isEdit ? (
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  {...register("publishImmediately")}
                  className="h-4 w-4 accent-[var(--color-accent)]"
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Publish immediately
                  </p>
                  <p className="text-xs text-muted">
                    Requires a reference video and poster.
                  </p>
                </div>
              </label>
            ) : (
              <p className="text-xs text-muted">
                Saving updates the draft version.
              </p>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">

              <Link
                href="/admin/templates"
                className="rounded-full border border-line-strong bg-base px-6 py-3 text-center text-sm font-semibold text-muted transition-colors hover:text-foreground"
              >
                Cancel
              </Link>

              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center justify-center rounded-full bg-accent px-8 py-3 text-sm font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : isEdit
                    ? "Save Template"
                    : "Create Template"}
              </button>
            </div>
          </div>
        </div>
      </form>

      <BusyOverlay
        open={activeUpload !== null}
        title={
          activeUpload === "poster"
            ? "Uploading poster image"
            : "Uploading reference video"
        }
        description="Keep this tab open. Press Escape to cancel."
        progress={overlayProgress}
        onCancel={() => uploadAbortRef.current?.abort()}
      />
    </div>
  )
}

function StepCard({
  step,
  id,
  title,
  description,
  issues,
  children,
}: {
  step: number
  id: string
  title: string
  description: string
  issues: Array<{ message: string }>
  children: ReactNode
}) {
  return (
    <section
      id={id}
      className={`rounded-2xl border bg-surface p-6 sm:p-8 ${
        issues.length > 0 ? "border-red-500/40" : "border-line"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="font-mono text-xs uppercase tracking-wider text-accent">
            Step {step}
          </span>
          <h2 className="mt-1 font-display text-xl font-semibold text-foreground">
            {title}
          </h2>
          <p className="mt-1 max-w-2xl text-xs text-muted">{description}</p>
        </div>
        {issues.length > 0 && (
          <span className="rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-red-300">
            {issues.length} issue{issues.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      <div className="mt-6">{children}</div>
    </section>
  )
}

function Field({
  label,
  required,
  error,
  className,
  children,
}: {
  label: string
  required?: boolean
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <label className={`flex flex-col gap-2 ${className ?? ""}`}>
      <span className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
        {label}
        {required ? " *" : ""}
      </span>
      {children}
      {error && <span className="text-xs text-red-400">{error}</span>}
    </label>
  )
}
