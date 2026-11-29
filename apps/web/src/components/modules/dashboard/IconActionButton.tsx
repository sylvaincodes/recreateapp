"use client"

import type { ReactNode } from "react"

export interface IconActionButtonProps {
  label: string
  icon: ReactNode
  onClick: () => void
  disabled?: boolean
  className?: string
  tooltipAlign?: "center" | "right"
}

export function IconActionButton({
  label,
  icon,
  onClick,
  disabled = false,
  className = "",
  tooltipAlign = "center",
}: IconActionButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`group relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-base-soft/60 text-muted transition-colors hover:border-accent/50 hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {icon}
      <span
        role="tooltip"
        className={`pointer-events-none absolute bottom-full z-20 mb-2 whitespace-nowrap rounded-md border border-line bg-surface px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-foreground opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 ${
          tooltipAlign === "right"
            ? "right-0"
            : "left-1/2 -translate-x-1/2"
        }`}
      >
        {label}
      </span>
    </button>
  )
}
