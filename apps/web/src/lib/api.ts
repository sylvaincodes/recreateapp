import type {
  AdminStats,
  AdminTemplate,
  AdminGeneration,
  AdminUser,
} from "@repo/shared"

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "/api"

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    headers: {
      "Content-Type": "application/json",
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
    stats: () => apiRequest<AdminStats>("/api/admin/stats"),
    templates: {
      getAll: () => apiRequest<AdminTemplate[]>("/api/admin/templates"),
      getById: (id: string) =>
        apiRequest<AdminTemplate>(`/api/admin/templates/${id}`),
      create: (data: any) =>
        apiRequest<AdminTemplate>("/api/admin/templates", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: any) =>
        apiRequest<AdminTemplate>(`/api/admin/templates/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        }),
      publish: (id: string) =>
        apiRequest<{ ok: boolean }>(`/api/admin/templates/${id}/publish`, {
          method: "POST",
          body: JSON.stringify({ versionNumber: 1 }),
        }),
      unpublish: (id: string) =>
        apiRequest<{ ok: boolean }>(`/api/admin/templates/${id}/unpublish`, {
          method: "POST",
        }),
      delete: (id: string) =>
        apiRequest<{ ok: boolean }>(`/api/admin/templates/${id}`, {
          method: "DELETE",
        }),
    },
    generations: {
      getAll: () => apiRequest<AdminGeneration[]>("/api/admin/generations"),
    },
    accounts: {
      getAll: () => apiRequest<AdminUser[]>("/api/admin/accounts"),
    },
  },
  templates: {
    getAll: () => apiRequest<any[]>("/templates"),
    getBySlug: (slug: string) => apiRequest<any>(`/templates/${slug}`),
  },
  generations: {
    create: (data: any) =>
      apiRequest<any>("/generations", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    getAll: () => apiRequest<any[]>("/generations"),
    getById: (id: string) => apiRequest<any>(`/generations/${id}`),
  },
  uploads: {
    presign: (data: any) =>
      apiRequest<any>("/uploads/presign", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    complete: (id: string) =>
      apiRequest<any>(`/uploads/${id}/complete`, { method: "POST" }),
  },
  credits: {
    getBalance: () => apiRequest<{ balance: number }>("/credits/balance"),
  },
}
