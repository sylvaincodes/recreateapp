import type {
  AdminStats,
  AdminTemplate,
  AdminGeneration,
  AdminUser,
} from "@repo/shared"
import { getToken } from "./auth-client"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"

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

export const api = {
  auth: {
    signIn: (data: any) =>
      apiRequest<{ user: any }>("/auth/sign-in", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    signUp: (data: any) =>
      apiRequest<{ user: any }>("/auth/sign-up", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    signOut: () => apiRequest<{ ok: boolean }>("/auth/sign-out", {
      method: "POST",
    }),
    session: () => apiRequest<{ user: any }>("/auth/session"),
  },
  admin: {
    stats: () => apiRequest<AdminStats>("/v1/admin/stats"),
    templates: {
      getAll: () => apiRequest<AdminTemplate[]>("/v1/admin/templates"),
      getById: (id: string) =>
        apiRequest<AdminTemplate>(`/v1/admin/templates/${id}`),
      create: (data: any) =>
        apiRequest<AdminTemplate>("/v1/admin/templates", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: any) =>
        apiRequest<AdminTemplate>(`/v1/admin/templates/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        }),
      publish: (id: string) =>
        apiRequest<{ ok: boolean }>(`/v1/admin/templates/${id}/publish`, {
          method: "POST",
          body: JSON.stringify({ versionNumber: 1 }),
        }),
      unpublish: (id: string) =>
        apiRequest<{ ok: boolean }>(`/v1/admin/templates/${id}/unpublish`, {
          method: "POST",
        }),
      delete: (id: string) =>
        apiRequest<{ ok: boolean }>(`/v1/admin/templates/${id}`, {
          method: "DELETE",
        }),
    },
    generations: {
      getAll: () => apiRequest<AdminGeneration[]>("/v1/admin/generations"),
    },
    accounts: {
      getAll: () => apiRequest<AdminUser[]>("/v1/admin/accounts"),
    },
    me: () => apiRequest<{ id: string; email: string; role: string; status: string }>("/v1/me"),
  },
  templates: {
    getAll: () => apiRequest<any[]>("/v1/templates"),
    getBySlug: (slug: string) => apiRequest<any>(`/v1/templates/${slug}`),
  },
  generations: {
    create: (data: any) =>
      apiRequest<any>("/v1/generations", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    getAll: () => apiRequest<any[]>("/v1/generations"),
    getById: (id: string) => apiRequest<any>(`/v1/generations/${id}`),
  },
  uploads: {
    presign: (data: any) =>
      apiRequest<any>("/v1/uploads/presign", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    complete: (id: string) =>
      apiRequest<any>(`/v1/uploads/${id}/complete`, { method: "POST" }),
  },
  credits: {
    getBalance: () => apiRequest<{ balance: number }>("/v1/credits/balance"),
  },
}
