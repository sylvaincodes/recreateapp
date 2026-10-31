import { api } from "./api"

export type AdminUploadKind = "source_video" | "preview_video" | "poster"

export async function uploadAdminAsset(
  file: File,
  kind: AdminUploadKind,
): Promise<string> {
  const presign = await api.admin.uploads.presign({
    fileName: file.name,
    contentType: file.type,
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
  return complete.publicUrl
}
