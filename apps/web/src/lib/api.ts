import type {
  AdminGeneration,
  AdminStats,
  AdminTemplate,
  AdminUser,
} from "@repo/shared"
import { getToken } from "./auth-client"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1"

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const token = await getToken()

  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  })

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`)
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

  const res = await fetch(`${API_BASE}${endpoint}`, {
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
      const res2 = await fetch(`${API_BASE}${endpoint}`, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${freshToken}`,
          ...options.headers,
        },
        ...options,
      })
      if (!res2.ok) {
        throw new Error(`API error: ${res2.status}`)
      }
      return res2.json()
    }
    throw new Error(`API error: ${res.status}`)
  }

  if (!res.ok) {
    throw new Error(`API error: ${res.status}`)
  }

  return res.json()
}

export const api = {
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
    generations: {
      getAll: () => apiRequestWithCache<AdminGeneration[]>("/admin/generations"),
    },
    accounts: {
      getAll: () => apiRequestWithCache<AdminUser[]>("/admin/accounts"),
    },
    me: () =>
      apiRequestWithCache<{ id: string; email: string; role: string; status: string }>(
        "/users/me",
      ),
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
