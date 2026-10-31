const ACTIVE_STATUSES = new Set([
  "QUEUED",
  "VALIDATING",
  "SUBMITTED",
  "PROCESSING",
  "DOWNLOADING",
  "POST_PROCESSING",
  "RETRY_QUEUED",
])

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—"
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export function formatStatus(status: string) {
  if (!status) return "Unknown"
  return status
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ")
}

export function isActiveGeneration(status: string) {
  return ACTIVE_STATUSES.has(status?.toUpperCase())
}

export function generationStatusClasses(status: string) {
  const normalized = status?.toUpperCase()
  if (normalized === "COMPLETED") {
    return "border-accent/20 bg-accent/10 text-accent"
  }
  if (normalized === "FAILED" || normalized === "CANCELLED") {
    return "border-red-500/25 bg-red-500/10 text-red-400"
  }
  if (normalized === "RETRY_QUEUED") {
    return "border-yellow-500/25 bg-yellow-500/10 text-yellow-400"
  }
  return "border-cyan/25 bg-cyan/10 text-cyan"
}
