const METADATA_TIMEOUT_MS = 5000

export type VideoMetadata = {
  durationSec: number | null
  aspectRatio: string | null
  width: number | null
  height: number | null
}

const EMPTY_METADATA: VideoMetadata = {
  durationSec: null,
  aspectRatio: null,
  width: null,
  height: null,
}

/**
 * Normalize a browser-reported video duration into the integer form field.
 * Returns null when the value cannot be used for billing.
 */
export function ceilVideoDurationSec(seconds: number): number | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null

  const rounded = Math.ceil(seconds)
  return rounded > 0 ? rounded : null
}

function greatestCommonDivisor(a: number, b: number): number {
  let x = a
  let y = b
  while (y !== 0) {
    const remainder = x % y
    x = y
    y = remainder
  }
  return x
}

/**
 * Reduce the browser-reported pixel dimensions to a display ratio, e.g.
 * 1080x1920 -> "9:16". Returns null when dimensions are missing or invalid.
 */
export function aspectRatioFromDimensions(
  width: number,
  height: number,
): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null

  const w = Math.round(width)
  const h = Math.round(height)
  if (w <= 0 || h <= 0) return null

  const divisor = greatestCommonDivisor(w, h)
  if (divisor <= 0) return null

  return `${w / divisor}:${h / divisor}`
}

/**
 * Only apply a detected duration if the upload it came from is still the
 * template's current preview video. `null` means detection failed.
 */
export function detectedDurationForAsset(
  seconds: number | null,
  currentAssetId: string | undefined | null,
  uploadedAssetId: string,
): number | null {
  if (seconds === null) return null
  if (currentAssetId !== uploadedAssetId) return null
  return seconds
}

/**
 * Read an uploaded video's metadata using the browser's decoder. This only
 * reads container metadata; it does not download or parse the file twice.
 * Returns nulls when the browser cannot decode the file or the values are
 * missing/unusable, so the caller can leave fields for manual entry.
 */
export function readVideoMetadata(
  file: File,
  timeoutMs = METADATA_TIMEOUT_MS,
): Promise<VideoMetadata> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.resolve(EMPTY_METADATA)
  }

  return new Promise((resolve) => {
    let settled = false
    let timeoutId = 0

    const url = URL.createObjectURL(file)
    const video = document.createElement("video")
    video.style.display = "none"
    document.body.appendChild(video)

    const cleanup = () => {
      if (timeoutId) window.clearTimeout(timeoutId)
      video.removeEventListener("loadedmetadata", onMetadata)
      video.removeEventListener("durationchange", onMetadata)
      video.removeEventListener("error", onFailure)
      video.removeAttribute("src")
      video.remove()
      URL.revokeObjectURL(url)
    }

    const finish = (value: VideoMetadata) => {
      if (settled) return
      settled = true
      cleanup()
      resolve(value)
    }

    const onMetadata = (event: Event) => {
      const durationSec = ceilVideoDurationSec(video.duration)
      const width = video.videoWidth > 0 ? video.videoWidth : null
      const height = video.videoHeight > 0 ? video.videoHeight : null
      const aspectRatio =
        width !== null && height !== null
          ? aspectRatioFromDimensions(width, height)
          : null
      const metadata: VideoMetadata = { durationSec, aspectRatio, width, height }
      // durationchange can briefly report Infinity; keep waiting for real
      // metadata unless we already have usable dimensions.
      if (durationSec !== null) finish(metadata)
      else if (event.type === "loadedmetadata" && aspectRatio !== null) {
        finish(metadata)
      }
    }
    const onFailure = () => finish(EMPTY_METADATA)

    video.preload = "metadata"
    video.muted = true
    video.addEventListener("loadedmetadata", onMetadata)
    video.addEventListener("durationchange", onMetadata)
    video.addEventListener("error", onFailure)
    timeoutId = window.setTimeout(() => finish(EMPTY_METADATA), timeoutMs) as unknown as number
    video.src = url
    video.load()
  })
}

export function readVideoDurationSec(
  file: File,
  timeoutMs = METADATA_TIMEOUT_MS,
): Promise<number | null> {
  return readVideoMetadata(file, timeoutMs).then((metadata) => metadata.durationSec)
}
