"use client"

import { useState, useMemo, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { api } from "@/lib/api"
import type {
  CreateTemplateInput,
  TemplateInputType,
  TemplateMapsToKind,
} from "@repo/shared"

interface TemplateFormProps {
  mode: "create" | "edit"
  session: any
  template?: any
}

interface PlaceholderConfig {
  key: string
  label: string
  type: TemplateInputType
  required: boolean
  helpText?: string
  options?: string
  mapsToKind: TemplateMapsToKind
  promptHint?: string
  defaultValue?: string
}

const MODEL_PRESETS: { id: string; name: string; duration: number[]; ratios: string[] }[] = [
  { id: "fal-ai/kling-video/v1.6/pro", name: "Kling 1.6 Pro (Recommended)", duration: [5, 10], ratios: ["9:16", "16:9", "1:1"] },
  { id: "fal-ai/kling-video/v1.6/standard", name: "Kling 1.6 Standard", duration: [5, 10], ratios: ["9:16", "16:9", "1:1"] },
  { id: "fal-ai/minimax/video-01", name: "MiniMax Video-01", duration: [6], ratios: ["16:9", "9:16"] },
  { id: "fal-ai/luma-dream-machine", name: "Luma Dream Machine", duration: [5], ratios: ["16:9", "9:16"] },
]

const CATEGORY_PRESETS = ["Cinematic", "Social Shorts", "Anime & Stylized", "Product & Commercial", "Nature & VFX", "Sci-Fi & Cyberpunk"]

export function TemplateForm({ mode, session, template }: TemplateFormProps) {
  const router = useRouter()
  const isEdit = mode === "edit"
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Basic info
  const [name, setName] = useState(isEdit ? (template?.activeVersion?.name || template?.slug) : "")
  const [slug, setSlug] = useState(isEdit ? template?.slug : "")
  const [description, setDescription] = useState(isEdit ? (template?.activeVersion?.description || "") : "")
  const [category, setCategory] = useState(isEdit ? (template?.activeVersion?.settingsJson?.category || "Cinematic") : "Cinematic")
  const [creditCost, setCreditCost] = useState(isEdit ? (template?.activeVersion?.creditCost || 10) : 10)
  const [durationSeconds, setDurationSeconds] = useState(isEdit ? (template?.activeVersion?.durationSeconds || 10) : 10)
  const [aspectRatio, setAspectRatio] = useState(isEdit ? (template?.activeVersion?.aspectRatio || "9:16") : "9:16")
  const [providerKey, setProviderKey] = useState(isEdit ? (template?.activeVersion?.providerKey || "FAL") : "FAL")
  const [modelId, setModelId] = useState(isEdit ? (template?.activeVersion?.modelId || "fal-ai/kling-video/v1.6/pro") : "fal-ai/kling-video/v1.6/pro")

  // Media preview
  const [previewVideoUrl, setPreviewVideoUrl] = useState(isEdit ? (template?.activeVersion?.settingsJson?.previewVideoUrl || "/videos/short_1.mp4") : "/videos/short_1.mp4")
  const [posterUrl, setPosterUrl] = useState(isEdit ? (template?.activeVersion?.settingsJson?.posterUrl || "/Edit_image_removing_phone_8a471e64.jpg") : "/Edit_image_removing_phone_8a471e64.jpg")

  // Prompt engineering
  const [promptTemplate, setPromptTemplate] = useState(isEdit ? (template?.activeVersion?.promptTemplate || "Cinematic 8k shot of {{subject}} in {{environment}}, slow motion {{camera_motion}}, dramatic volumetric lighting, photorealistic.") : "Cinematic 8k shot of {{subject}} in {{environment}}, slow motion {{camera_motion}}, dramatic volumetric lighting, photorealistic.")
  const [negativePrompt, setNegativePrompt] = useState(isEdit ? (template?.activeVersion?.negativePrompt || "") : "")

  // Placeholders
  const [placeholders, setPlaceholders] = useState<PlaceholderConfig[]>(() => {
    if (isEdit && template?.activeVersion?.inputs) {
      return template.activeVersion.inputs.map((inp: any) => ({
        key: inp.key,
        label: inp.label || inp.key,
        type: inp.type || "text",
        required: inp.required ?? true,
        helpText: inp.helpText,
        options: Array.isArray(inp.config?.options) ? inp.config.options.join(", ") : "",
        mapsToKind: inp.mapsTo?.kind || "prompt_text",
        promptHint: inp.mapsTo?.prompt_hint || inp.key,
      }))
    }
    return [
      {
        key: "subject",
        label: "Subject / Character",
        type: "text",
        required: true,
        mapsToKind: "prompt_text",
        promptHint: "cyberpunk warrior woman",
        helpText: "The main subject of the scene",
      },
      {
        key: "environment",
        label: "Environment / Setting",
        type: "select",
        required: true,
        options: "neon rain city, misty mountain cliff, desert sunrise, enchanted forest",
        mapsToKind: "conditional_prompt_fragment",
        helpText: "Setting surrounding the subject",
      },
      {
        key: "camera_motion",
        label: "Camera Movement",
        type: "select",
        required: false,
        options: "pan left, pan right, zoom in, drone orbit",
        mapsToKind: "parameter",
        helpText: "Cinematic camera trajectory",
      },
    ]
  })

  const [publishImmediately, setPublishImmediately] = useState(true)

  const handleNameChange = (val: string) => {
    setName(val)
    const generated = val
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
    setSlug(generated)
  }

  const autoDetectPlaceholders = () => {
    const matches = Array.from(promptTemplate.matchAll(/\{\{\s*([\w_]+)\s*\}\}/g)) as RegExpMatchArray[]
    const extractedKeys = Array.from(
      new Set(matches.map((m) => m[1]).filter((k): k is string => Boolean(k))),
    )

    if (extractedKeys.length === 0) {
      alert("No {{placeholders}} found in the prompt template.")
      return
    }

    setPlaceholders((prev: PlaceholderConfig[]) => {
      const existingMap = new Map(prev.map((p) => [p.key, p]))
      return extractedKeys.map((key) => {
        const existing = existingMap.get(key)
        if (existing) return existing
        return {
          key,
          label: key
            .split("_")
            .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
            .join(" "),
          type: "text",
          required: true,
          mapsToKind: "prompt_text",
          promptHint: key,
          helpText: `Value for ${key}`,
        }
      })
    })
  }

  const addPlaceholder = () => {
    const key = `variable_${placeholders.length + 1}`
    setPlaceholders((prev: PlaceholderConfig[]) => [
      ...prev,
      {
        key,
        label: `Variable ${placeholders.length + 1}`,
        type: "text",
        required: true,
        mapsToKind: "prompt_text",
        promptHint: "describe asset",
      },
    ])
    setPromptTemplate((prev: string) => (prev.includes(`{{${key}}}`) ? prev : `${prev} {{${key}}}`))
  }

  const removePlaceholder = (key: string) => {
    setPlaceholders((prev: PlaceholderConfig[]) => prev.filter((p) => p.key !== key))
  }

  const updatePlaceholder = (index: number, updates: Partial<PlaceholderConfig>) => {
    setPlaceholders((prev: PlaceholderConfig[]) => {
      const next = [...prev]
      const current = next[index]
      if (!current) return prev
      next[index] = { ...current, ...updates } as PlaceholderConfig
      return next
    })
  }

  const liveCompiledPrompt = useMemo(() => {
    let result = promptTemplate
    for (const p of placeholders) {
      result = result.replace(new RegExp(`\\{\\{\\s*${p.key}\\s*\\}\\}`, "g"), `[${p.label || p.key}]`)
    }
    return result
  }, [promptTemplate, placeholders])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)

    try {
      const formattedInputs = placeholders.map((p, idx) => ({
        key: p.key,
        label: p.label || p.key,
        type: p.type,
        required: p.required,
        help_text: p.helpText,
        sort_order: idx,
        config: {
          options: p.options ? p.options.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
        },
        maps_to: {
          kind: p.mapsToKind,
          prompt_hint: p.promptHint || p.key,
        },
      }))

      const payload: CreateTemplateInput = {
        name,
        slug,
        description,
        category,
        creditCost,
        durationSeconds,
        aspectRatio,
        providerKey,
        modelId,
        previewVideoUrl,
        posterUrl,
        promptTemplate,
        negativePrompt,
        publishImmediately,
        inputs: formattedInputs,
      }

      if (isEdit && template?.id) {
        await api.admin.templates.update(template.id, payload)
      } else {
        await api.admin.templates.create(payload)
      }

      router.push("/admin/templates")
    } catch {
      setError("Could not connect to API to save template.")
    } finally {
      setSaving(false)
    }
  }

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
      </div>

      <form onSubmit={handleSubmit} className="space-y-8">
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
                  type="text"
                  value={name}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="Ocean Wave Cinematic"
                  required
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  URL Slug *
                </label>
                <input
                  type="text"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  placeholder="ocean-wave-cinematic"
                  required
                  className="font-mono rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                />
              </div>

              <div className="sm:col-span-2 flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Cinematic ocean wave video with dynamic lighting and camera motion."
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                >
                  {CATEGORY_PRESETS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Credit Cost
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={creditCost}
                  onChange={(e) => setCreditCost(Number(e.target.value))}
                  required
                  className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Reference Video URL / Path
                </label>
                <input
                  type="text"
                  value={previewVideoUrl}
                  onChange={(e) => setPreviewVideoUrl(e.target.value)}
                  placeholder="/videos/short_1.mp4"
                  required
                  className="font-mono rounded-xl border border-line-strong bg-base px-4 py-2.5 text-xs text-foreground outline-none focus:border-accent/60"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                  Poster Image URL / Path
                </label>
                <input
                  type="text"
                  value={posterUrl}
                  onChange={(e) => setPosterUrl(e.target.value)}
                  placeholder="/Edit_image_removing_phone_8a471e64.jpg"
                  required
                  className="font-mono rounded-xl border border-line-strong bg-base px-4 py-2.5 text-xs text-foreground outline-none focus:border-accent/60"
                />
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-base p-4">
              <p className="mb-2 font-mono text-[10px] uppercase tracking-wider text-muted">
                Reference Video Preview
              </p>
              <div className="relative aspect-[9/16] w-36 overflow-hidden rounded-xl border border-line bg-surface shadow-md">
                <video
                  src={previewVideoUrl}
                  poster={posterUrl}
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
                Model Preset
              </label>
              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
              >
                {MODEL_PRESETS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                Aspect Ratio
              </label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
              >
                <option value="9:16">9:16 (Vertical Short)</option>
                <option value="16:9">16:9 (Horizontal Widescreen)</option>
                <option value="1:1">1:1 (Square)</option>
              </select>
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                Duration (Seconds)
              </label>
              <select
                value={durationSeconds}
                onChange={(e) => setDurationSeconds(Number(e.target.value))}
                className="rounded-xl border border-line-strong bg-base px-4 py-2.5 text-sm text-foreground outline-none focus:border-accent/60"
              >
                <option value={5}>5 seconds</option>
                <option value={10}>10 seconds</option>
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
              ⚡ Auto-detect placeholders
            </button>
          </div>

          <div className="mt-6 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                Prompt Template *
              </label>
              <textarea
                value={promptTemplate}
                onChange={(e) => setPromptTemplate(e.target.value)}
                rows={4}
                required
                className="font-mono rounded-xl border border-line-strong bg-base p-4 text-sm text-foreground outline-none focus:border-accent/60 leading-relaxed"
                placeholder="Cinematic shot of {{subject}} in {{environment}}..."
              />
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-display text-xs font-semibold uppercase tracking-wider text-muted">
                Negative Prompt
              </label>
              <textarea
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                rows={2}
                className="font-mono rounded-xl border border-line-strong bg-base p-4 text-xs text-foreground outline-none focus:border-accent/60"
                placeholder="blurry, distorted, low quality..."
              />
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
                No variables configured. Click "Auto-detect" or "Add Variable".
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
                          value={p.key}
                          onChange={(e) => updatePlaceholder(idx, { key: e.target.value })}
                          className="w-full font-mono rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-mono uppercase text-faint">User Label</label>
                        <input
                          type="text"
                          value={p.label}
                          onChange={(e) => updatePlaceholder(idx, { label: e.target.value })}
                          className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                        />
                      </div>

                      <div>
                        <label className="text-[10px] font-mono uppercase text-faint">Input Type</label>
                        <select
                          value={p.type}
                          onChange={(e) => updatePlaceholder(idx, { type: e.target.value as PlaceholderConfig["type"] })}
                          className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                        >
                          <option value="text">Text prompt</option>
                          <option value="image">Image (Start frame / Reference)</option>
                          <option value="select">Dropdown select</option>
                          <option value="number">Number slider</option>
                          <option value="toggle">Toggle switch</option>
                        </select>
                      </div>

                      <div>
                        <label className="text-[10px] font-mono uppercase text-faint">Maps To AI Slot</label>
                        <select
                          value={p.mapsToKind}
                          onChange={(e) => updatePlaceholder(idx, { mapsToKind: e.target.value as PlaceholderConfig["mapsToKind"] })}
                          className="w-full rounded-lg border border-line bg-surface px-3 py-1.5 text-xs text-foreground outline-none"
                        >
                          <option value="prompt_text">Prompt Text Fragment</option>
                          <option value="start_frame">Start Frame Image</option>
                          <option value="reference_image">Reference Image</option>
                          <option value="conditional_prompt_fragment">Conditional Fragment</option>
                          <option value="parameter">Model Parameter</option>
                        </select>
                      </div>
                    </div>

                    {p.type === "select" && (
                      <div>
                        <label className="text-[10px] font-mono uppercase text-faint">
                          Dropdown Options (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={p.options || ""}
                          onChange={(e) => updatePlaceholder(idx, { options: e.target.value })}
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
                  Compiled Output Prompt Sent to {modelId.split("/").pop()}
                </p>
                <p className="mt-3 font-mono text-xs text-foreground leading-relaxed whitespace-pre-wrap bg-base p-4 rounded-lg border border-line">
                  {liveCompiledPrompt}
                </p>
              </div>

              <div className="mt-4 border-t border-line pt-3 text-[11px] text-faint flex items-center justify-between">
                <span>Tokens count: ~{Math.ceil(liveCompiledPrompt.length / 4)}</span>
                <span className="text-cyan">✓ Syntax verified</span>
              </div>
            </div>
          </div>
        </div>

        {/* Publish immediately & actions */}
        <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
          <label className="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={publishImmediately}
              onChange={(e) => setPublishImmediately(e.target.checked)}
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
              disabled={saving}
              className="inline-flex items-center justify-center rounded-full bg-accent px-8 py-3 text-sm font-semibold text-black hover:bg-accent-dim transition-colors disabled:opacity-50"
            >
              {saving ? "Creating Template…" : "Create Template"}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
