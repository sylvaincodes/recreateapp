"use client"

import Link from "next/link"
import { Clock3, Play } from "lucide-react"
import type { AdminTemplate } from "@repo/shared"
import { TemplateStatusBadge } from "@/components/modules/dashboard/StatusBadge"

function templateName(template: AdminTemplate) {
  return template.activeVersion?.name || template.slug
}

function templateCategory(template: AdminTemplate) {
  return (
    template.category?.name ||
    template.activeVersion?.settingsJson?.category ||
    "Template"
  )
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

interface PublicTemplateCardProps {
  template: AdminTemplate
}

export function PublicTemplateCard({ template }: PublicTemplateCardProps) {
  const version = template.activeVersion
  const posterUrl = templatePoster(template)
  const previewUrl = templatePreviewUrl(template)
  const creditCost = version?.creditCost ?? 0
  const durationSeconds = version?.durationSeconds ?? 0

  const signInUrl = `/auth/signin?next=/generate/${template.slug}`

  return (
    <Link
      href={signInUrl}
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface transition-all duration-300 hover:-translate-y-0.5 hover:border-accent/40"
      prefetch={true}
    >
      <div className="relative h-[420px] w-full bg-surface-2 overflow-hidden shrink-0 group">
        <div className="absolute inset-0 w-full h-full bg-cover bg-center" style={{ backgroundImage: `url(${posterUrl})` }} />
        {previewUrl && (
          <video
            className="absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-300"
            autoPlay
            muted
            loop
            playsInline
            poster={posterUrl}
          >
            <source src={previewUrl} type="video/mp4" />
          </video>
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
            {durationSeconds}s
          </span>
        </div>
        <div className="absolute bottom-3 right-3 flex items-center gap-1 rounded-full border border-accent/20 bg-accent/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-accent backdrop-blur">
          <Play className="h-3 w-3" /> {creditCost} cr
        </div>
      </div>

      <div className="flex flex-col p-4">
        <div className="flex items-start justify-between gap-3 mb-2">
          <h2 className="font-display text-lg font-semibold tracking-tight text-foreground line-clamp-1">
            {templateName(template)}
          </h2>
        </div>
        <p className="text-sm text-muted line-clamp-2 mb-4">
          {template.activeVersion?.description || `Create cinematic AI video with the ${templateName(template)} template.`}
        </p>
        <div className="mt-auto pt-4 border-t border-line-strong">
          <span className="flex items-center justify-between text-sm font-medium text-foreground">
            <span>Start creating</span>
            <span className="font-mono text-xs">{creditCost} cr</span>
          </span>
        </div>
      </div>
    </Link>
  )
}
