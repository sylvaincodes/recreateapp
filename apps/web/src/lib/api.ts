import type {
  AdminGeneration,
  AdminStats,
  AdminTemplate,
  AdminUser,
  CreateProviderModelInput,
  ProviderModel,
  UpdateProviderModelInput,
} from "@repo/shared"
import { getToken } from "./auth-client"

const configuredApiUrl =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"
const API_BASE = configuredApiUrl
  .replace(/\/+$/, "")
  .endsWith("/api/v1")
  ? configuredApiUrl.replace(/\/+$/, "")
  : `${configuredApiUrl.replace(/\/+$/, "")}/api/v1`
const REQUEST_TIMEOUT_MS = 15_000

export interface Me {
  id: string
  email: string
  name?: string | null
  role: string
  status: string
}

export interface PresignUploadResult {
  key: string
  uploadUrl: string
  publicUrl: string
  expiresIn: number
}

export interface CompleteUploadResult {
  key: string
  publicUrl: string
  size: number | null
  contentType: string | null
}

export class ApiError extends Error {
  status: number

  constructor(status: number, message?: string) {
    super(message || `API error: ${status}`)
    this.name = "ApiError"
    this.status = status
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  const text = await res.text().catch(() => "")
  if (!text) return new ApiError(res.status)

  try {
    const body = JSON.parse(text) as { message?: unknown; error?: unknown }
    const message =
      typeof body.message === "string"
        ? body.message
        : Array.isArray(body.message)
          ? body.message.join(", ")
          : typeof body.error === "string"
            ? body.error
            : ""
    if (message) return new ApiError(res.status, message.slice(0, 500))
  } catch {
    // Fall through to the raw response body.
  }

  return new ApiError(res.status, text.slice(0, 500))
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
): Promise<Response> {
  try {
    return await fetch(input, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (error) {
    const name = (error as { name?: string } | null)?.name
    if (name === "TimeoutError" || name === "AbortError") {
      throw new ApiError(408)
    }
    throw new ApiError(0)
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getToken()

  const res = await fetchWithTimeout(`${API_BASE}${endpoint}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  })

  if (!res.ok) {
    throw await toApiError(res)
  }

  return res.json()
}

let cachedToken: string | null = null

export function setCachedToken(token: string | null) {
  cachedToken = token
}

export function clearCachedToken() {
  cachedToken = null
}

export async function getCachedToken(): Promise<string | null> {
  if (cachedToken) return cachedToken
  const token = await getToken()
  cachedToken = token
  return token
}

export async function apiRequestWithCache<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getCachedToken()

  const res = await fetchWithTimeout(`${API_BASE}${endpoint}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  })

  if (res.status === 401) {
    // Token may have expired; fetch a fresh one and retry once
    const freshToken = await getToken()
    cachedToken = freshToken
    if (freshToken) {
      const res2 = await fetchWithTimeout(`${API_BASE}${endpoint}`, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${freshToken}`,
          ...options.headers,
        },
        ...options,
      })
      if (!res2.ok) {
        throw await toApiError(res2)
      }
      return res2.json()
    }
    throw await toApiError(res)
  }

  if (!res.ok) {
    throw await toApiError(res)
  }

  return res.json()
}

function getMe() {
  return apiRequestWithCache<Me>("/users/me")
}

export const api = {
  me: getMe,
  signOut: () => {
    clearCachedToken()
    return Promise.resolve({ ok: true })
  },
  admin: {
    stats: () => apiRequestWithCache<AdminStats>("/admin/stats"),
    templates: {
      getAll: () => apiRequestWithCache<AdminTemplate[]>("/admin/templates"),
      getById: (id: string) =>
        apiRequestWithCache<AdminTemplate>(`/admin/templates/${id}`),
      create: (data: any) =>
        apiRequestWithCache<AdminTemplate>("/admin/templates", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: any) =>
        apiRequestWithCache<AdminTemplate>(`/admin/templates/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        }),
      publish: (id: string) =>
        apiRequestWithCache<{ ok: boolean }>(`/admin/templates/${id}/publish`, {
          method: "POST",
          body: JSON.stringify({ versionNumber: 1 }),
        }),
      unpublish: (id: string) =>
        apiRequestWithCache<{ ok: boolean }>(`/admin/templates/${id}/unpublish`, {
          method: "POST",
        }),
      delete: (id: string) =>
        apiRequestWithCache<{ ok: boolean }>(`/admin/templates/${id}`, {
          method: "DELETE",
        }),
    },
    models: {
      getAll: (params?: { status?: string; mode?: string }) => {
        const search = new URLSearchParams()
        if (params?.status) search.set("status", params.status)
        if (params?.mode) search.set("mode", params.mode)
        const query = search.toString()
        return apiRequestWithCache<ProviderModel[]>(
          `/admin/models${query ? `?${query}` : ""}`,
        )
      },
      create: (data: CreateProviderModelInput) =>
        apiRequestWithCache<ProviderModel>("/admin/models", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: UpdateProviderModelInput) =>
        apiRequestWithCache<ProviderModel>(`/admin/models/${id}`, {
          method: "PATCH",
          body: JSON.stringify(data),
        }),
    },
    uploads: {
      presign: (data: {
        fileName: string
        contentType: string
        kind: "source_video" | "preview_video" | "poster"
        size?: number
      }) =>
        apiRequestWithCache<PresignUploadResult>("/admin/uploads/presign", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      complete: (key: string) =>
        apiRequestWithCache<CompleteUploadResult>("/admin/uploads/complete", {
          method: "POST",
          body: JSON.stringify({ key }),
        }),
    },
    generations: {
      getAll: () => apiRequestWithCache<AdminGeneration[]>("/admin/generations"),
    },
    accounts: {
      getAll: () => apiRequestWithCache<AdminUser[]>("/admin/accounts"),
    },
    me: getMe,
  },
  templates: {
    getAll: () => apiRequestWithCache<any[]>("/templates"),
    getBySlug: (slug: string) => apiRequestWithCache<any>(`/templates/${slug}`),
  },
  generations: {
    create: (data: any) =>
      apiRequestWithCache<any>("/generations", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    getAll: () => apiRequestWithCache<any[]>("/generations"),
    getById: (id: string) => apiRequestWithCache<any>(`/generations/${id}`),
  },
  uploads: {
    presign: (data: any) =>
      apiRequestWithCache<any>("/uploads/presign", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    complete: (id: string) =>
      apiRequestWithCache<any>(`/uploads/${id}/complete`, { method: "POST" }),
  },
  credits: {
    getBalance: () => apiRequestWithCache<{ balance: number }>("/credits/balance"),
  },
}
