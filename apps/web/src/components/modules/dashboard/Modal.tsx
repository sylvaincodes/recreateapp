"use client"

import * as React from "react"

export interface ModalProps {
  open: boolean
  onClose: () => void
  title?: string
  closeOnEscape?: boolean
  panelClassName?: string
  bodyClassName?: string
  children: React.ReactNode
}

export function Modal({
  open,
  onClose,
  title,
  closeOnEscape = false,
  panelClassName,
  bodyClassName,
  children,
}: ModalProps) {
  React.useEffect(() => {
    if (!open || !closeOnEscape) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open, closeOnEscape, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? "modal-title" : undefined}
    >
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative h-[80vh] w-full ${panelClassName ?? "max-w-[70%]"}`}>
        <div className="rounded-2xl border border-line bg-surface shadow-2xl flex h-full flex-col">
          {title && (
            <div className="flex items-center justify-between px-6 py-4 border-b border-line bg-surface/50">
              <h2 className="modal-title text-lg font-semibold text-foreground tracking-tight">
                {title}
              </h2>
              <button
                onClick={onClose}
                className="rounded-full p-1.5 text-muted hover:bg-surface-2 hover:text-foreground transition-colors"
                aria-label="Close modal"
                title="Close modal"
              >
                <span className="sr-only">Close</span>
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}
          <div className={bodyClassName ?? "p-6 flex-1 overflow-y-auto"}>
            {children}
          </div>
        </div>
      </div>
    </div>
  )
}
