import type { UploadPresignInput } from "@repo/shared"
import { api } from "./api"

export type AdminUploadKind = "source_video" | "preview_video" | "poster"

export interface AdminUploadResult {
  assetId: string
  key: string
  publicUrl: string
}

export async function uploadAdminAsset(
  file: File,
  kind: AdminUploadKind,
): Promise<AdminUploadResult> {
  const presign = await api.admin.uploads.presign({
    fileName: file.name,
    contentType: file.type as UploadPresignInput["contentType"],
    kind,
    size: file.size,
  })

  const upload = await fetch(presign.uploadUrl, {
    method: "PUT",
    headers: { "Content-Type": file.type },
    body: file,
  })

  if (!upload.ok) {
    throw new Error(`Upload failed with status ${upload.status}`)
  }

  const complete = await api.admin.uploads.complete(presign.key)
  return {
    assetId: complete.assetId,
    key: complete.key,
    publicUrl: complete.publicUrl,
  }
}
