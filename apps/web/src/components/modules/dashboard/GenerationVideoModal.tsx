"use client"

import { Download, Info, Play } from "lucide-react"
import { useState } from "react"
import type { ReactNode } from "react"
import type { AdminGeneration } from "@repo/shared"
import { downloadVideo, videoFileName } from "@/lib/download-video"
import { GenerationStatusBadge } from "./StatusBadge"
import { IconActionButton } from "./IconActionButton"
import { Modal } from "./Modal"
import { formatDate } from "./utils"

type GenerationVideoModalProps = {
  generation: AdminGeneration | null
  open: boolean
  onClose: () => void
  initialMode?: "player" | "details"
  posterUrl?: string | null
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface-2/40 px-3 py-2">
      <dt className="font-mono text-[10px] uppercase tracking-wider text-faint">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-foreground">{children}</dd>
    </div>
  )
}

export function GenerationVideoModal({
  generation,
  open,
  onClose,
  initialMode = "player",
  posterUrl,
}: GenerationVideoModalProps) {
  const modeKey = `${generation?.id ?? ""}|${open ? "open" : "closed"}|${initialMode}`
  const [modeState, setModeState] = useState({ key: modeKey, mode: initialMode })
  const mode = modeState.key === modeKey ? modeState.mode : initialMode

  const setMode = (nextMode: "player" | "details") => {
    setModeState({ key: modeKey, mode: nextMode })
  }

  if (!generation) return null

  const title =
    generation.templateVersion?.name ||
    generation.template?.slug ||
    "Untitled video"
  const hasVideo = Boolean(generation.outputUrl)
  const activeMode = hasVideo ? mode : "details"
  const isPlayer = activeMode === "player"
  const inputs = Object.entries(generation.inputValuesJson ?? {}).filter(
    ([key]) => !key.startsWith("_"),
  )

  const handleDownload = () => {
    if (!generation.outputUrl) return
    void downloadVideo(generation.outputUrl, videoFileName(generation))
  }

  const tabClass = (active: boolean) =>
    `group inline-flex items-center gap-2 rounded-full px-4 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors ${
      active
        ? "border border-line-strong bg-surface-2 text-foreground"
        : "border border-transparent text-muted hover:text-accent"
    }`

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      closeOnEscape
      panelClassName={isPlayer ? "max-w-[min(1100px,94vw)]" : undefined}
      bodyClassName={
        isPlayer ? "flex-1 min-h-0 overflow-hidden p-4" : undefined
      }
    >
      <div
        className={`flex min-h-0 flex-col ${isPlayer ? "h-full gap-3" : "gap-5"}`}
      >
        {hasVideo && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line pb-4">
            <button
              type="button"
              title="Play video"
              className={tabClass(activeMode === "player")}
              onClick={() => setMode("player")}
            >
              <Play className="h-4 w-4" />
              <span className="group-hover:text-accent">Video</span>
            </button>
            <button
              type="button"
              title="View generation details"
              className={tabClass(activeMode === "details")}
              onClick={() => setMode("details")}
            >
              <Info className="h-4 w-4" />
              <span className="group-hover:text-accent">Details</span>
            </button>
            <div className="ml-auto">
              <IconActionButton
                label="Download video"
                icon={<Download className="h-4 w-4" />}
                onClick={handleDownload}
              />
            </div>
          </div>
        )}

        {isPlayer ? (
          <div className="flex min-h-0 flex-1 flex-col gap-3">
            <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line bg-black">
              <video
                className="absolute inset-0 h-full w-full object-contain"
                controls
                autoPlay
                playsInline
                preload="metadata"
                aria-label={title}
                poster={posterUrl ?? undefined}
              >
                <source src={generation.outputUrl ?? undefined} type="video/mp4" />
                Your browser does not support the video tag.
              </video>
            </div>
            <p className="text-xs text-muted">
              Use the player controls to pause, seek, or go fullscreen.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            <dl className="grid gap-3 sm:grid-cols-2">
              <DetailRow label="Status">
                <GenerationStatusBadge status={generation.status} />
              </DetailRow>
              <DetailRow label="Model">
                <span className="break-all">
                  {generation.templateVersion?.modelId ||
                    generation.modelId ||
                    "—"}
                </span>
              </DetailRow>
              <DetailRow label="Duration">
                {generation.templateVersion?.durationSeconds ?? 0}s
              </DetailRow>
              <DetailRow label="Credits used">
                {generation.creditsSpent ?? generation.creditsReserved ?? 0} cr
              </DetailRow>
              <DetailRow label="Created">
                {formatDate(generation.createdAt)}
              </DetailRow>
              <DetailRow label="Completed">
                {formatDate(generation.completedAt)}
              </DetailRow>
              <DetailRow label="Generation ID">
                <span className="break-all font-mono text-xs">{generation.id}</span>
              </DetailRow>
            </dl>

            {inputs.length > 0 && (
              <section>
                <h3 className="mb-3 font-mono text-[10px] uppercase tracking-wider text-faint">
                  Inputs
                </h3>
                <dl className="grid gap-3 sm:grid-cols-2">
                  {inputs.map(([key, value]) => (
                    <div
                      key={key}
                      className="rounded-lg border border-line bg-surface-2/40 px-3 py-2"
                    >
                      <dt className="font-mono text-[10px] uppercase tracking-wider text-faint">
                        {key.replace(/_/g, " ")}
                      </dt>
                      <dd className="mt-1 break-all text-xs text-foreground">
                        {typeof value === "string"
                          ? value
                          : value == null
                            ? "—"
                            : JSON.stringify(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
