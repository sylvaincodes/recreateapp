import type { UploadPresignInput } from "@repo/shared"
import { api } from "./api"

export type AdminUploadKind = "source_video" | "preview_video" | "poster"

export interface AdminUploadProgress {
  loaded: number
  total: number
  percent: number
}

export interface AdminUploadOptions {
  onProgress?: (progress: AdminUploadProgress) => void
  signal?: AbortSignal
}

export interface AdminUploadResult {
  assetId: string
  previewUrl: string
}

function putFile(
  url: string,
  file: File,
  { onProgress, signal }: AdminUploadOptions,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Upload cancelled", "AbortError"))
      return
    }

    const xhr = new XMLHttpRequest()
    let settled = false

    const cleanup = () => {
      signal?.removeEventListener("abort", abort)
    }

    const fail = (error: Error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }

    const succeed = () => {
      if (settled) return
      settled = true
      cleanup()
      resolve()
    }

    const abort = () => xhr.abort()

    xhr.open("PUT", url)
    xhr.setRequestHeader("Content-Type", file.type)
    signal?.addEventListener("abort", abort, { once: true })

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return
      const percent = Math.round((event.loaded / event.total) * 100)
      onProgress?.({ loaded: event.loaded, total: event.total, percent })
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.({ loaded: file.size, total: file.size, percent: 100 })
        succeed()
        return
      }
      fail(new Error(`Upload failed with status ${xhr.status}`))
    }

    xhr.onerror = () => fail(new Error("Upload failed. Check storage CORS settings."))
    xhr.onabort = () => fail(new DOMException("Upload cancelled", "AbortError"))
    xhr.send(file)
  })
}

export async function uploadAdminAsset(
  file: File,
  kind: AdminUploadKind,
  options: AdminUploadOptions = {},
): Promise<AdminUploadResult> {
  if (options.signal?.aborted) {
    throw new DOMException("Upload cancelled", "AbortError")
  }

  const presign = await api.admin.uploads.presign({
    fileName: file.name,
    contentType: file.type as UploadPresignInput["contentType"],
    kind,
    size: file.size,
  })

  await putFile(presign.uploadUrl, file, options)

  const complete = await api.admin.uploads.complete(presign.key)
  return {
    assetId: complete.assetId,
    previewUrl: complete.publicUrl,
  }
}
