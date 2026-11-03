"use client"

import { useState, useCallback } from "react"
import { Upload, Image as ImageIcon, X, Link as LinkIcon, ImageMinus as ImageMinusIcon } from "lucide-react"

interface ImageUploadProps {
  value: string | null
  onChange: (value: string | null) => void
  label?: string
  accept?: string
  maxSizeMB?: number
}

export function ImageUpload({
  value,
  onChange,
  label = "Reference Image",
  accept = "image/jpeg,image/png,image/webp,image/avif",
  maxSizeMB = 10,
}: ImageUploadProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const handleUrlChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const url = e.target.value.trim()
      if (!url) {
        setPreviewUrl(null)
        setUploadError(null)
        onChange(null)
        return
      }
      try {
        new URL(url)
        setPreviewUrl(url)
        setUploadError(null)
        onChange(url)
      } catch {
        setUploadError("Invalid URL")
      }
    },
    [onChange],
  )

  const handleFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0]
      if (!file) return

      if (!accept.includes(file.type)) {
        setUploadError("Invalid file type")
        return
      }

      if (file.size > maxSizeMB * 1024 * 1024) {
        setUploadError(`File too large (max ${maxSizeMB}MB)`)
        return
      }

      setUploading(true)
      setUploadError(null)

      try {
        const formData = new FormData()
        formData.append("file", file)
        formData.append("fileName", file.name)
        formData.append("contentType", file.type)
        formData.append("kind", "output")
        formData.append("size", file.size.toString())

        const presignedResponse = await fetch("/api/v1/uploads/presign", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            fileName: file.name,
            contentType: file.type,
            kind: "output",
            size: file.size,
          }),
        })

        if (!presignedResponse.ok) {
          throw new Error("Failed to get upload URL")
        }

        const presignedData = await presignedResponse.json()

        const uploadResponse = await fetch(presignedData.uploadUrl, {
          method: "PUT",
          body: file,
          headers: {
            "Content-Type": file.type,
          },
        })

        if (!uploadResponse.ok) {
          throw new Error("Upload failed")
        }

        const completeResponse = await fetch("/api/v1/uploads/complete", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ key: presignedData.key }),
        })

        if (!completeResponse.ok) {
          throw new Error("Failed to complete upload")
        }

        const completeData = await completeResponse.json()
        const publicUrl = completeData.publicUrl

        setPreviewUrl(publicUrl)
        setUploadError(null)
        onChange(publicUrl)
      } catch {
        setUploadError("Upload failed. Please try again.")
      } finally {
        setUploading(false)
      }
    },
    [accept, maxSizeMB, onChange],
  )

  const handleRemove = useCallback(() => {
    setPreviewUrl(null)
    setUploadError(null)
    onChange(null)
  }, [onChange])

  const displayUrl = previewUrl || value

  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 text-sm font-medium text-foreground">
        {label}
      </label>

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
            onClick={handleRemove}
            className="absolute -top-2 -right-2 rounded-full p-1.5 text-red-400 hover:bg-red-500/20 hover:text-red-500 transition-colors"
            aria-label="Remove image"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3 p-3 rounded-lg border border-line-strong bg-surface-2/50">
          <div className="flex flex-col items-center gap-1 text-center">
            <Upload className="h-6 w-6 text-muted" />
            <span className="text-xs text-muted uppercase tracking-wider">
              Upload image
            </span>
          </div>
          <input
            type="file"
            accept={accept}
            onChange={handleFileChange}
            className="hidden"
          />
          <div className="flex-1"></div>
          <button
            type="button"
            onClick={() => {
              // Focus hidden file input via label click alternative
              // We'll use a separate paste button instead
            }}
            className="hidden"
          />
          <div className="flex items-center gap-2 px-4 py-2 rounded-lg border border-line-strong bg-surface text-xs text-muted cursor-pointer hover:bg-surface-2 hover:text-foreground transition-colors">
            <LinkIcon className="h-3 w-3" />
            <span>Paste URL</span>
          </div>
          <input
            type="text"
            placeholder="Paste image URL"
            value={value || ""}
            onChange={handleUrlChange}
            className="flex-1 rounded-full border border-line-strong bg-surface py-2 pl-4 pr-4 text-sm text-foreground outline-none transition-colors focus:border-accent/60 placeholder:text-faint"
          />
        </div>
      )}
    </div>
  )
}
