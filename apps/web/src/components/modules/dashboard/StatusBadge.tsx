import { formatStatus, generationStatusClasses } from "./utils"

export function GenerationStatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${generationStatusClasses(
        status,
      )}`}
    >
      {formatStatus(status)}
    </span>
  )
}

export function TemplateStatusBadge({ status }: { status: string }) {
  const published = status?.toUpperCase() === "PUBLISHED"

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
        published
          ? "border-accent/20 bg-accent/10 text-accent"
          : "border-yellow-500/20 bg-yellow-500/10 text-yellow-400"
      }`}
    >
      {formatStatus(status)}
    </span>
  )
}
