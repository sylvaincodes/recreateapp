"use client"

import Link from "next/link"
import type { AdminSession, AdminStats } from "@repo/shared"

interface DashboardStatsProps {
  session: AdminSession | null
  stats: AdminStats
}

export function DashboardStats({ stats }: DashboardStatsProps) {
  const {
    users = 0,
    templates = 0,
    publishedTemplates = 0,
    draftTemplates = 0,
    generations = 0,
    completedGenerations = 0,
    activeGenerations = 0,
    recentTemplates = [],
    recentGenerations = [],
  } = stats

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Overview
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Admin Dashboard
          </h1>
          <p className="mt-2 text-sm text-muted">
            Monitor AI video creation metrics, active template pipelines, and user activity.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/admin/templates/new"
            className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-accent-dim"
          >
            <span>+</span>
            <span>New Template</span>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-line bg-surface p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              Templates
            </span>
            <span className="text-xl">🎬</span>
          </div>
          <p className="mt-4 font-display text-3xl font-bold text-foreground">
            {templates}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
            <span className="font-medium text-accent">
              {publishedTemplates} published
            </span>
            <span>·</span>
            <span>{draftTemplates} drafts</span>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              Generations
            </span>
            <span className="text-xl">⚡</span>
          </div>
          <p className="mt-4 font-display text-3xl font-bold text-foreground">
            {generations}
          </p>
          <div className="mt-2 flex items-center gap-2 text-xs text-muted">
            <span className="font-medium text-cyan">
              {activeGenerations} in progress
            </span>
            <span>·</span>
            <span className="text-muted">{completedGenerations} completed</span>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              Users
            </span>
            <span className="text-xl">👥</span>
          </div>
          <p className="mt-4 font-display text-3xl font-bold text-foreground">
            {users}
          </p>
          <div className="mt-2 text-xs text-muted">
            <span>Registered user accounts</span>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              AI Provider
            </span>
            <span className="flex h-2.5 w-2.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-accent" />
            </span>
          </div>
          <p className="mt-4 font-display text-xl font-bold text-foreground">
            Fal.ai Kling 1.6
          </p>
          <div className="mt-2 text-xs text-muted">
            <span>Provider adapter ready</span>
          </div>
        </div>
      </div>

      {/* Grid: Recent Templates & Recent Generations */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                Recent Templates
              </h2>
              <p className="text-xs text-muted">Curated AI shorts ready for recreation</p>
            </div>
            <Link
              href="/admin/templates"
              className="text-xs font-semibold text-accent hover:underline"
            >
              View all →
            </Link>
          </div>

          {recentTemplates.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line p-8 text-center">
              <p className="text-sm text-muted">No templates created yet.</p>
              <Link
                href="/admin/templates/new"
                className="mt-3 inline-block text-xs font-semibold text-accent hover:underline"
              >
                Create your first template →
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {recentTemplates.map((t) => (
                <div
                  key={t.id}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-medium text-foreground">
                      {t.name}
                    </p>
                    <p className="font-mono text-xs text-faint truncate">
                      /{t.slug}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider font-semibold ${
                        t.status === "PUBLISHED"
                          ? "bg-accent/10 text-accent border border-accent/20"
                          : "bg-yellow-500/10 text-yellow-400 border border-yellow-500/20"
                      }`}
                    >
                      {t.status}
                    </span>
                    <Link
                      href={`/admin/templates/${t.id}`}
                      className="text-xs text-muted hover:text-foreground"
                    >
                      Edit
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-line bg-surface p-6 sm:p-7">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                Recent Generations
              </h2>
              <p className="text-xs text-muted">Latest video render jobs</p>
            </div>
            <Link
              href="/admin/generations"
              className="text-xs font-semibold text-accent hover:underline"
            >
              View all →
            </Link>
          </div>

          {recentGenerations.length === 0 ? (
            <div className="rounded-xl border border-dashed border-line p-8 text-center">
              <p className="text-sm text-muted">No generations initiated yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-line">
              {recentGenerations.map((g) => (
                <div
                  key={g.id}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-sm font-medium text-foreground">
                      {g.templateVersion?.name || g.template?.slug || "Video Generation"}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {g.user?.email || "Anonymous user"}
                    </p>
                  </div>
                  <div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider font-semibold ${
                        g.status === "COMPLETED"
                          ? "bg-green-500/10 text-green-400 border border-green-500/20"
                          : g.status === "FAILED"
                            ? "bg-red-500/10 text-red-400 border border-red-500/20"
                            : "bg-cyan/10 text-cyan border border-cyan/20"
                      }`}
                    >
                      {g.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
