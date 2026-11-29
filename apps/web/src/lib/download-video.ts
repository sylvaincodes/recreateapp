type DownloadableGeneration = {
  id?: string
  templateVersion?: { name?: string | null } | null
  template?: { slug?: string | null } | null
  createdAt?: string | Date | null
}

export function videoFileName(generation: DownloadableGeneration): string {
  const rawName =
    generation.templateVersion?.name ?? generation.template?.slug ?? "video"

  const slug =
    rawName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "video"

  const createdAt = generation.createdAt
    ? new Date(generation.createdAt)
    : null
  const datePart =
    createdAt && !Number.isNaN(createdAt.getTime())
      ? createdAt.toISOString().slice(0, 10)
      : null
  const idPart = generation.id?.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8) ?? null

  return [slug, datePart, idPart].filter(Boolean).join("-") + ".mp4"
}

export async function downloadVideo(
  url: string,
  fileName: string,
): Promise<void> {
  try {
    const response = await fetch(url)
    if (!response.ok) {
      throw new Error(`Download failed: ${response.status}`)
    }

    const blob = await response.blob()
    const objectUrl = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = objectUrl
    anchor.download = fileName
    anchor.rel = "noopener"
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
  } catch {
    const fallback = window.open(url, "_blank", "noopener,noreferrer")
    if (fallback) {
      fallback.opener = null
    }
  }
}
