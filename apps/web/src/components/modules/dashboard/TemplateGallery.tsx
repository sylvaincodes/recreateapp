"use client"

import { useMemo, useState } from "react"
import type { AdminTemplate } from "@repo/shared"
import { Clock3, Film, Search, Sparkles } from "lucide-react"
import { EmptyState } from "./EmptyState"
import { TemplateStatusBadge } from "./StatusBadge"
import { GenerationForm } from "./GenerationForm"
import { Modal } from "./Modal"

function templateName(template: AdminTemplate) {
  return template.activeVersion?.name || template.slug
}

function templateCategory(template: AdminTemplate) {
  return template.activeVersion?.settingsJson?.category || "Template"
}

function templatePoster(template: AdminTemplate) {
  return (
    template.activeVersion?.posterUrl ||
    template.activeVersion?.settingsJson?.posterUrl ||
    "/Edit_image_removing_phone_8a471e64.jpg"
  )
}

function templatePreviewUrl(template: AdminTemplate) {
  return template.activeVersion?.previewUrl
}

function TemplateSkeleton() {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface-2/30 animate-pulse">
      <div className="relative h-[420px] w-full bg-surface-2 overflow-hidden">
        <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-surface-2/40 via-surface-2/20 to-surface-2/40 animate-[shimmer_2s_infinite]" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="h-4 w-3/4 rounded-full bg-surface-2 mb-3" />
        <div className="h-3 w-1/2 rounded-full bg-surface-2 mb-2" />
        <div className="h-3 w-1/3 rounded-full bg-surface-2" />
      </div>
    </article>
  )
}

export function TemplateGallery({ templates, loading }: { templates: AdminTemplate[]; loading?: boolean }) {
  const [query, setQuery] = useState("")
  const [category, setCategory] = useState("All")
  const [hoveredTemplateId, setHoveredTemplateId] = useState<string | null>(null)
  const [generatingTemplate, setGeneratingTemplate] = useState<AdminTemplate | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

  const categories = useMemo(() => {
    const values = new Set(
      templates.map((template) => templateCategory(template)).filter(Boolean),
    )
    return ["All", ...Array.from(values)]
  }, [templates])

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase()

    return templates.filter((template) => {
      const matchesCategory =
        category === "All" || templateCategory(template) === category
      if (!matchesCategory) return false
      if (!search) return true

      const haystack = [
        templateName(template),
        template.slug,
        templateCategory(template),
        template.activeVersion?.description || "",
      ]
        .join(" ")
        .toLowerCase()

      return haystack.includes(search)
    })
  }, [category, query, templates])

  const handleMouseEnter = (templateId: string) => {
    setHoveredTemplateId(templateId)
  }

  const handleMouseLeave = () => {
    setHoveredTemplateId(null)
  }

  const handleGenerateClick = (template: AdminTemplate) => {
    setGeneratingTemplate(template)
    setModalOpen(true)
  }

  if (loading) {
    return (
      <div className="space-y-8">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Template Library
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Find your next scene
          </h1>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <TemplateSkeleton key={i} />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
          Template Library
        </span>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Find your next scene
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Browse curated AI video templates. Each scene is ready to be recreated
          with your own assets.
        </p>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search templates…"
            className="w-full rounded-full border border-line-strong bg-surface py-2.5 pl-11 pr-4 text-sm text-foreground outline-none transition-colors placeholder:text-faint focus:border-accent/60"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {categories.map((item) => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              className={`rounded-full border px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors ${
                category === item
                  ? "border-line-strong bg-surface-2 text-foreground"
                  : "border-transparent text-muted hover:text-foreground"
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Film className="h-5 w-5" />}
          title={templates.length === 0 ? "No templates yet" : "No matches"}
          description={
            templates.length === 0
              ? "Published templates will appear here once they are available."
              : "Try a different search term or category."
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((template) => {
              const version = template.activeVersion
              const previewUrl = templatePreviewUrl(template)
              const isHovered = hoveredTemplateId === template.id

              return (
                <article
                  key={template.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/40"
                  onMouseEnter={() => handleMouseEnter(template.id)}
                  onMouseLeave={handleMouseLeave}
                >
                  <div className="relative h-[420px] w-full bg-surface-2 overflow-hidden shrink-0">
                    {previewUrl && isHovered ? (
                      <video
                        className="absolute inset-0 w-full h-full object-cover"
                        autoPlay
                        muted
                        loop
                        playsInline
                        poster={templatePoster(template)}
                        onLoadedMetadata={(e) => {
                          const video = e.target as HTMLVideoElement
                          video.play().catch(() => {})
                        }}
                      >
                        <source src={previewUrl} type="video/mp4" />
                        Your browser does not support the video tag.
                      </video>
                    ) : (
                      <div
                        className="absolute inset-0 w-full h-full bg-cover bg-center"
                        style={{
                          backgroundImage: `url(${templatePoster(template)})`,
                        }}
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-base/80 via-transparent to-transparent" />
                    <div className="absolute left-3 top-3">
                      <TemplateStatusBadge status={template.status} />
                    </div>
                    <div className="absolute bottom-3 left-3 flex items-center gap-2">
                      <span className="rounded-full border border-line-strong bg-base/80 px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-foreground backdrop-blur">
                        {templateCategory(template)}
                      </span>
                      <span className="flex items-center gap-1 rounded-full border border-line-strong bg-base/80 px-2.5 py-0.5 font-mono text-[10px] text-muted backdrop-blur">
                        <Clock3 className="h-3 w-3" />
                        {version?.durationSeconds ?? 0}s
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col p-4">
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <h2 className="font-display text-lg font-semibold tracking-tight text-foreground line-clamp-1">
                        {templateName(template)}
                      </h2>
                      <span className="shrink-0 rounded-full border border-accent/20 bg-accent/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                        {version?.creditCost ?? 0} cr
                      </span>
                    </div>

                    <button
                      onClick={() => handleGenerateClick(template)}
                      className="w-full rounded-full border px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider transition-colors border-line-strong text-foreground hover:border-accent/60 hover:bg-accent/10"
                    >
                      Generate
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={generatingTemplate?.activeVersion?.name || "Generate Video"}
      >
        {generatingTemplate && (
          <GenerationForm template={generatingTemplate} onClose={() => setModalOpen(false)} />
        )}
      </Modal>
    </div>
  )
}
