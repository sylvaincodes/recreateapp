"use client"

import { useCallback, useRef, useState } from "react"
import { Upload, X } from "lucide-react"
import {
  DEFAULT_REFERENCE_IMAGE_LIMITS,
  describeReferenceImageLimits,
  referenceImageAccept,
  referenceImageFormatFromMimeType,
  resolveReferenceImageLimits,
  validateReferenceImageMetadata,
  type ReferenceImageLimits,
} from "@repo/shared"
import { api } from "@/lib/api"

interface ImageUploadProps {
  value: string | null
  onChange: (value: string | null) => void
  label?: string
  modelId?: string
  limits?: ReferenceImageLimits | null
  id?: string
  describedBy?: string
}

async function readImageDimensions(file: File) {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file)
    const dimensions = { width: bitmap.width, height: bitmap.height }
    bitmap.close?.()
    return dimensions
  }

  return await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      resolve({ width: image.naturalWidth, height: image.naturalHeight })
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error("unreadable_image"))
    }
    image.src = objectUrl
  })
}

export function ImageUpload({
  value,
  onChange,
  label = "Reference Image",
  modelId,
  limits,
  id,
  describedBy,
}: ImageUploadProps) {
  const resolvedLimits = resolveReferenceImageLimits(
    limits ? { referenceImageLimits: limits } : undefined,
  )
  const accept = referenceImageAccept(resolvedLimits)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return

      setUploading(true)
      setUploadError(null)

      try {
        const format = referenceImageFormatFromMimeType(file.type)
        const dimensions = await readImageDimensions(file)
        const issues = validateReferenceImageMetadata(
          {
            width: dimensions.width,
            height: dimensions.height,
            format,
            mimeType: file.type,
            size: file.size,
          },
          resolvedLimits,
        )
        if (issues.length > 0) {
          setUploadError(issues[0]?.message ?? "Invalid reference image.")
          setPreviewUrl(null)
          onChange(null)
          return
        }

        const presigned = await api.uploads.presign({
          fileName: file.name,
          contentType: file.type,
          kind: "reference_image",
          modelId,
          size: file.size,
        })

        const uploadResponse = await fetch(presigned.uploadUrl, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": file.type },
        })
        if (!uploadResponse.ok) {
          throw new Error("Upload failed")
        }

        const completed = await api.uploads.complete(presigned.key)
        setPreviewUrl(completed.publicUrl)
        setUploadError(null)
        onChange(completed.publicUrl)
      } catch (error) {
        setUploadError(
          error instanceof Error && error.message === "unreadable_image"
            ? "Reference image could not be read."
            : "Upload failed. Please try again.",
        )
        setPreviewUrl(null)
        onChange(null)
      } finally {
        setUploading(false)
        e.target.value = ""
      }
    },
    [modelId, onChange, resolvedLimits],
  )

  const handleRemove = useCallback(() => {
    setPreviewUrl(null)
    setUploadError(null)
    onChange(null)
  }, [onChange])

  const displayUrl = previewUrl || value

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="flex items-center gap-2 text-sm font-medium text-foreground"
      >
        {label}
      </label>
      <p className="text-[10px] text-muted">
        {describeReferenceImageLimits(resolvedLimits)}
      </p>

      {uploadError && (
        <div className="rounded-lg border border-red-500/25 bg-red-500/10 p-3 text-sm text-red-400">
          {uploadError}
        </div>
      )}

      {displayUrl ? (
        <div className="relative flex items-center gap-3 p-3 rounded-lg border border-line-strong bg-surface-2/50">
          <div className="relative h-24 w-32 flex-shrink-0 rounded-lg overflow-hidden bg-surface border border-line-strong">
            <img
              src={displayUrl}
              alt="Preview"
              className="h-full w-full object-cover"
              onError={(e) => {
                const target = e.target as HTMLImageElement
                target.src = "/Edit_image_removing_phone_8a471e64.jpg"
              }}
            />
          </div>
          <button
            type="button"
            onClick={handleRemove}
            className="absolute -top-2 -right-2 rounded-full p-1.5 text-red-400 hover:bg-red-500/20 hover:text-red-500 transition-colors"
            aria-label="Remove image"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3 p-3 rounded-lg border border-line-strong bg-surface-2/50">
          <input
            ref={fileInputRef}
            id={id}
            type="file"
            accept={accept}
            onChange={handleFileChange}
            aria-describedby={describedBy}
            className="hidden"
          />
          <Upload className="h-6 w-6 text-muted" />
          <div className="flex-1">
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg border border-line-strong bg-surface px-4 py-2 text-xs text-foreground hover:bg-surface-2 disabled:opacity-60"
            >
              {uploading ? "Uploading…" : "Upload image"}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
