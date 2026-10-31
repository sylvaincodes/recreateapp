import type { ReactNode } from "react"

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface/30 p-10 text-center">
      {icon && (
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface text-muted">
          {icon}
        </div>
      )}
      <p className="mt-4 font-display text-base font-semibold text-foreground">
        {title}
      </p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted">{description}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  )
}
