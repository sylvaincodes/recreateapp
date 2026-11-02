"use client"

import { createPortal } from "react-dom"

export interface BusyOverlayProps {
  open: boolean
  title: string
  description?: string
  progress?: number
  onCancel?: () => void
}

export function BusyOverlay({
  open,
  title,
  description,
  progress,
  onCancel,
}: BusyOverlayProps) {
  if (!open || typeof document === "undefined") return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-base/80 p-4 backdrop-blur-sm">
      <div
        role="status"
        aria-live="polite"
        className="w-full max-w-sm rounded-2xl border border-line-strong bg-surface p-6 shadow-xl"
      >
        <div className="flex items-center gap-3">
          <span className="h-3 w-3 animate-pulse rounded-full bg-accent" />
          <p className="font-display text-sm font-semibold text-foreground">
            {title}
          </p>
        </div>

        {description && (
          <p className="mt-2 text-xs text-muted">{description}</p>
        )}

        {typeof progress === "number" && (
          <div className="mt-4">
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
              />
            </div>
            <p className="mt-1 text-right font-mono text-[10px] text-faint">
              {Math.round(progress)}%
            </p>
          </div>
        )}

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="mt-5 w-full rounded-full border border-line-strong px-4 py-2 text-xs font-semibold text-muted transition-colors hover:text-foreground"
          >
            Cancel upload
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
