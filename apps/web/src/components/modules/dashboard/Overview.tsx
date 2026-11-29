"use client"

import Link from "next/link"
import type {
  AdminGeneration,
  AdminTemplate,
  GenerationSummary,
} from "@repo/shared"
import {
  Activity,
  CheckCircle2,
  Clapperboard,
  Coins,
  Film,
  Sparkles,
} from "lucide-react"
import { EmptyState } from "./EmptyState"
import { GenerationStatusBadge } from "./StatusBadge"
import { formatDate, isActiveGeneration } from "./utils"

interface OverviewProps {
  credits: number
  summary: GenerationSummary | null
  generations: AdminGeneration[]
  templates: AdminTemplate[]
}

function templateName(template: AdminTemplate) {
  return template.activeVersion?.name || template.slug
}

function templatePoster(template: AdminTemplate) {
  return (
    template.activeVersion?.posterUrl ||
    template.activeVersion?.settingsJson?.posterUrl ||
    "/Edit_image_removing_phone_8a471e64.jpg"
  )
}

function StatCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string
  value: number
  detail: string
  icon: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-6">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs uppercase tracking-wider text-muted">
          {label}
        </span>
        <span className="text-muted">{icon}</span>
      </div>
      <p className="mt-4 font-display text-3xl font-bold text-foreground">{value}</p>
      <p className="mt-2 text-xs text-muted">{detail}</p>
    </div>
  )
}

export function Overview({
  credits,
  summary,
  generations,
  templates,
}: OverviewProps) {
  const completed =
    summary?.completed ??
    generations.filter(
      (generation) => generation.status?.toUpperCase() === "COMPLETED",
    ).length
  const active =
    summary?.active ??
    generations.filter((generation) =>
      isActiveGeneration(generation.status),
    ).length
  const recentGenerations = [...generations]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 5)
  const recommendedTemplates = templates.slice(0, 3)

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Overview
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Your Studio
          </h1>
          <p className="mt-2 text-sm text-muted">
            Track your video generations, credits, and the latest templates.
          </p>
        </div>

        <Link
          href="/dashboard/templates"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
        >
          <Sparkles className="h-4 w-4" />
          Create a video
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Credits"
          value={credits}
          detail="Available for generations"
          icon={<Coins className="h-5 w-5" />}
        />
        <StatCard
          label="Videos"
          value={summary?.total ?? generations.length}
          detail="Total generations created"
          icon={<Clapperboard className="h-5 w-5" />}
        />
        <StatCard
          label="Completed"
          value={completed}
          detail="Finished renders"
          icon={<CheckCircle2 className="h-5 w-5" />}
        />
        <StatCard
          label="In progress"
          value={active}
          detail="Queued or processing"
          icon={<Activity className="h-5 w-5" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                Recent Videos
              </h2>
              <p className="text-xs text-muted">Your latest generations</p>
            </div>
            <Link
              href="/dashboard/generations"
              className="text-xs font-semibold text-accent hover:underline"
            >
              View all
            </Link>
          </div>

          {recentGenerations.length === 0 ? (
            <EmptyState
              icon={<Clapperboard className="h-5 w-5" />}
              title="No videos yet"
              description="Your generated videos will show up here once you start creating."
              action={
                <Link
                  href="/dashboard/templates"
                  className="inline-flex items-center rounded-full border border-line-strong px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:border-accent/50 hover:bg-surface-2"
                >
                  Browse templates
                </Link>
              }
            />
          ) : (
            <div className="divide-y divide-line">
              {recentGenerations.map((generation) => (
                <div
                  key={generation.id}
                  className="flex items-center justify-between gap-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-medium text-foreground">
                      {generation.templateVersion?.name ||
                        generation.template?.slug ||
                        "Untitled video"}
                    </p>
                    <p className="font-mono text-xs text-faint">
                      {formatDate(generation.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="font-mono text-xs text-muted">
                      {generation.creditsSpent ?? generation.creditsReserved ?? 0} cr
                    </span>
                    <GenerationStatusBadge status={generation.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                Recommended Templates
              </h2>
              <p className="text-xs text-muted">Start from a curated scene</p>
            </div>
            <Link
              href="/dashboard/templates"
              className="text-xs font-semibold text-accent hover:underline"
            >
              View library
            </Link>
          </div>

          {recommendedTemplates.length === 0 ? (
            <EmptyState
              icon={<Film className="h-5 w-5" />}
              title="Templates are on the way"
              description="Published templates will appear here. Check back soon."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-3">
              {recommendedTemplates.map((template) => (
                <div
                  key={template.id}
                  className="overflow-hidden rounded-xl border border-line bg-base-soft"
                >
                  <div
                    className="aspect-[9/16] w-full bg-surface-2 bg-cover bg-center"
                    style={{
                      backgroundImage: `url(${templatePoster(template)})`,
                    }}
                  />
                  <div className="p-3">
                    <p className="truncate font-display text-sm font-medium text-foreground">
                      {templateName(template)}
                    </p>
                    <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-faint">
                      {template.category?.name ||
                        template.activeVersion?.settingsJson?.category ||
                        "Template"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
        <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
          Quick actions
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Link
            href="/dashboard/templates"
            className="flex items-center gap-3 rounded-xl border border-line bg-base-soft p-4 transition-colors hover:border-accent/40 hover:bg-surface-2"
          >
            <Film className="h-5 w-5 text-accent" />
            <div>
              <p className="text-sm font-medium text-foreground">Browse templates</p>
              <p className="text-xs text-muted">Find a scene to recreate</p>
            </div>
          </Link>
          <Link
            href="/dashboard/generations"
            className="flex items-center gap-3 rounded-xl border border-line bg-base-soft p-4 transition-colors hover:border-accent/40 hover:bg-surface-2"
          >
            <Clapperboard className="h-5 w-5 text-cyan" />
            <div>
              <p className="text-sm font-medium text-foreground">My videos</p>
              <p className="text-xs text-muted">Review renders and statuses</p>
            </div>
          </Link>
          <Link
            href="/dashboard/credits"
            className="flex items-center gap-3 rounded-xl border border-line bg-base-soft p-4 transition-colors hover:border-accent/40 hover:bg-surface-2"
          >
            <Coins className="h-5 w-5 text-accent" />
            <div>
              <p className="text-sm font-medium text-foreground">Get credits</p>
              <p className="text-xs text-muted">Top up for more renders</p>
            </div>
          </Link>
        </div>
      </section>
    </div>
  )
}
