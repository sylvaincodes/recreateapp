import type {
  AdminGeneration,
  AdminStats,
  AdminTemplate,
  AdminUser,
  Asset,
  Category,
  CheckoutSessionResponse,
  CreateCheckoutSessionInput,
  CreateCreditPackInput,
  CreatePricingSettingsInput,
  CreatePriceInput,
  CreateProviderModelInput,
  CreateSubscriptionPlanInput,
  CreateTemplateInput,
  GenerateVideoRequestDto,
  GenerationSummary,
  CreditPack,
  ModelPrice,
  PaginatedAdminTemplates,
  PaginatedResponse,
  PricingPreviewRequest,
  PricingPreviewResponse,
  PlatformPricingSettings,
  ProviderCatalogResponse,
  ProviderConfigResponse,
  ProviderConfigUpdateInput,
  ProviderKey,
  ProviderModel,
  SubscriptionPlan,
  UpdateCreditPackInput,
  UpdatePricingSettingsInput,
  UpdatePriceInput,
  UpdateProviderModelInput,
  UpdateSubscriptionPlanInput,
  UpdateTemplateInput,
  UploadCompleteInput,
  UploadCompleteResult,
  UploadPresignInput,
  UploadPresignResult,
  UserSubscription,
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
const GENERATION_REQUEST_TIMEOUT_MS = 60_000

export interface Me {
  id: string
  email: string
  name?: string | null
  role: string
  status: string
}

export type PresignUploadResult = UploadPresignResult
export type CompleteUploadResult = UploadCompleteResult

export interface UploadPresignRequest {
  fileName: string
  contentType: string
  kind: string
  modelId?: string
  size?: number
}

export type AdminAsset = Asset & { publicUrl: string | null }

export interface ApiIssue {
  path: string
  message: string
  code?: string
}

export class ApiError extends Error {
  status: number
  issues: ApiIssue[]
  suggestion?: string

  constructor(
    status: number,
    message?: string,
    extras: { issues?: ApiIssue[]; suggestion?: string } = {},
  ) {
    super(message || `API error: ${status}`)
    this.name = "ApiError"
    this.status = status
    this.issues = extras.issues ?? []
    this.suggestion = extras.suggestion
  }
}

function fallbackMessage(status: number): string {
  if (status === 408) return "The request timed out. Please try again."
  if (status === 0) return "Could not connect to the API. Please try again."
  if (status === 409) return "That value is already in use."
  if (status === 503) return "The service is temporarily unavailable."
  return `API error: ${status}`
}

async function toApiError(res: Response): Promise<ApiError> {
  const text = await res.text().catch(() => "")
  if (!text) return new ApiError(res.status, fallbackMessage(res.status))

  try {
    const body = JSON.parse(text) as {
      message?: unknown
      error?: unknown
      issues?: unknown
      suggestion?: unknown
    }
    const message =
      typeof body.message === "string"
        ? body.message
        : Array.isArray(body.message)
          ? body.message.join(", ")
          : typeof body.error === "string"
            ? body.error
            : ""
    const issues: ApiIssue[] = Array.isArray(body.issues)
      ? body.issues
          .filter(
            (issue): issue is { path?: unknown; message?: unknown; code?: unknown } =>
              typeof issue === "object" && issue !== null,
          )
          .map((issue) => ({
            path: typeof issue.path === "string" ? issue.path : "",
            message:
              typeof issue.message === "string"
                ? issue.message
                : "Invalid value",
            code: typeof issue.code === "string" ? issue.code : undefined,
          }))
      : []
    const suggestion =
      typeof body.suggestion === "string" ? body.suggestion : undefined

    if (message || issues.length > 0) {
      return new ApiError(
        res.status,
        (message || issues[0]?.message || fallbackMessage(res.status)).slice(
          0,
          500,
        ),
        { issues, suggestion },
      )
    }
  } catch {
    // Fall through to the raw response body.
  }

  return new ApiError(res.status, text.slice(0, 500))
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {},
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  try {
    return await fetch(input, {
      ...init,
      signal: init.signal ?? AbortSignal.timeout(timeoutMs),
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
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const token = await getToken()

  const res = await fetchWithTimeout(
    `${API_BASE}${endpoint}`,
    {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
      ...options,
    },
    timeoutMs,
  )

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
  timeoutMs: number = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const token = await getCachedToken()

  const res = await fetchWithTimeout(
    `${API_BASE}${endpoint}`,
    {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
      ...options,
    },
    timeoutMs,
  )

  if (res.status === 401) {
    // Token may have expired; fetch a fresh one and retry once
    const freshToken = await getToken()
    cachedToken = freshToken
    if (freshToken) {
      const res2 = await fetchWithTimeout(
        `${API_BASE}${endpoint}`,
        {
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${freshToken}`,
            ...options.headers,
          },
          ...options,
        },
        timeoutMs,
      )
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

export interface PaginationParams {
  limit?: number
  cursor?: string
  status?: string
  mode?: string
  provider?: string
  search?: string
  categoryId?: string
}

function withQuery(path: string, params: PaginationParams = {}): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      search.set(key, String(value))
    }
  }
  const query = search.toString()
  return query ? `${path}?${query}` : path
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
      getAll: (params?: PaginationParams) =>
        apiRequestWithCache<PaginatedAdminTemplates>(
          withQuery("/admin/templates", params),
        ),
      getById: (id: string) =>
        apiRequestWithCache<AdminTemplate>(`/admin/templates/${id}`),
      create: (data: CreateTemplateInput) =>
        apiRequestWithCache<AdminTemplate>("/admin/templates", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: UpdateTemplateInput) =>
        apiRequestWithCache<AdminTemplate>(`/admin/templates/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        }),
      publish: (id: string) =>
        apiRequestWithCache<{ ok: boolean }>(`/admin/templates/${id}/publish`, {
          method: "POST",
          body: JSON.stringify({}),
        }),
      createVersion: (id: string) =>
        apiRequestWithCache<AdminTemplate>(`/admin/templates/${id}/versions`, {
          method: "POST",
        }),
      publishDraft: (id: string) =>
        apiRequestWithCache<{ ok: boolean }>(`/admin/templates/${id}/publish`, {
          method: "POST",
          body: JSON.stringify({}),
        }),
      unpublish: (id: string) =>
        apiRequestWithCache<{ ok: boolean }>(`/admin/templates/${id}/unpublish`, {
          method: "POST",
        }),
      delete: (id: string) =>
        apiRequestWithCache<{ ok: boolean }>(`/admin/templates/${id}`, {
          method: "DELETE",
        }),
      pricingPreview: (data: PricingPreviewRequest) =>
        apiRequestWithCache<PricingPreviewResponse>(
          "/admin/templates/pricing-preview",
          {
            method: "POST",
            body: JSON.stringify(data),
          },
        ),
    },
    providers: {
      getAll: () =>
        apiRequestWithCache<ProviderConfigResponse[]>("/admin/providers"),
      update: (provider: ProviderKey, data: ProviderConfigUpdateInput) =>
        apiRequestWithCache<ProviderConfigResponse>(
          `/admin/providers/${provider}`,
          {
            method: "PATCH",
            body: JSON.stringify(data),
          },
        ),
    },
    models: {
      getPage: (params?: PaginationParams) =>
        apiRequestWithCache<PaginatedResponse<ProviderModel>>(
          withQuery("/admin/models", params),
        ),
      getAll: async (params?: PaginationParams): Promise<ProviderModel[]> => {
        const items: ProviderModel[] = []
        let cursor: string | undefined
        do {
          const page = await api.admin.models.getPage({
            ...params,
            cursor,
            limit: 100,
          })
          items.push(...page.items)
          cursor = page.nextCursor ?? undefined
        } while (cursor)
        return items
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
    prices: {
      getAll: () =>
        apiRequestWithCache<ModelPrice[]>("/admin/prices"),
      getById: (id: string) =>
        apiRequestWithCache<ModelPrice>(`/admin/prices/${id}`),
      create: (data: CreatePriceInput) =>
        apiRequestWithCache<ModelPrice>("/admin/prices", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: UpdatePriceInput) =>
        apiRequestWithCache<ModelPrice>(`/admin/prices/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        }),
      delete: (id: string) =>
        apiRequestWithCache<{ ok: boolean }>(`/admin/prices/${id}`, {
          method: "DELETE",
        }),
    },
    pricingSettings: {
      getCurrent: () =>
        apiRequestWithCache<PlatformPricingSettings | null>(
          "/admin/pricing-settings/current",
        ),
      create: (data: CreatePricingSettingsInput) =>
        apiRequestWithCache<PlatformPricingSettings>("/admin/pricing-settings", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: UpdatePricingSettingsInput) =>
        apiRequestWithCache<PlatformPricingSettings>(
          `/admin/pricing-settings/${id}`,
          {
            method: "PUT",
            body: JSON.stringify(data),
          },
        ),
    },
    subscriptionPlans: {
      getAll: () =>
        apiRequestWithCache<SubscriptionPlan[]>("/admin/subscription-plans"),
      getById: (id: string) =>
        apiRequestWithCache<SubscriptionPlan>(
          `/admin/subscription-plans/${id}`,
        ),
      create: (data: CreateSubscriptionPlanInput) =>
        apiRequestWithCache<SubscriptionPlan>("/admin/subscription-plans", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: UpdateSubscriptionPlanInput) =>
        apiRequestWithCache<SubscriptionPlan>(
          `/admin/subscription-plans/${id}`,
          {
            method: "PUT",
            body: JSON.stringify(data),
          },
        ),
    },
    creditPacks: {
      getAll: () =>
        apiRequestWithCache<CreditPack[]>("/admin/credit-packs"),
      getById: (id: string) =>
        apiRequestWithCache<CreditPack>(`/admin/credit-packs/${id}`),
      create: (data: CreateCreditPackInput) =>
        apiRequestWithCache<CreditPack>("/admin/credit-packs", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      update: (id: string, data: UpdateCreditPackInput) =>
        apiRequestWithCache<CreditPack>(`/admin/credit-packs/${id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        }),
    },
    uploads: {
      presign: (data: UploadPresignInput) =>
        apiRequestWithCache<PresignUploadResult>("/admin/uploads/presign", {
          method: "POST",
          body: JSON.stringify(data),
        }),
      complete: (key: string) =>
        apiRequestWithCache<CompleteUploadResult>("/admin/uploads/complete", {
          method: "POST",
          body: JSON.stringify({ key } satisfies UploadCompleteInput),
        }),
    },
    assets: {
      getById: (id: string) =>
        apiRequestWithCache<AdminAsset>(`/admin/assets/${id}`),
    },
    categories: {
      getAll: () => apiRequestWithCache<Category[]>("/admin/categories"),
    },
    generations: {
      getAll: (params?: PaginationParams) =>
        apiRequestWithCache<PaginatedResponse<AdminGeneration>>(
          withQuery("/admin/generations", params),
        ),
    },
    accounts: {
      getAll: () => apiRequestWithCache<AdminUser[]>("/admin/accounts"),
      changeRole: (id: string, role: string) =>
        apiRequestWithCache<AdminUser>(`/admin/accounts/${id}/role`, {
          method: "PATCH",
          body: JSON.stringify({ role }),
        }),
    },
    me: getMe,
  },
  providers: {
    getCatalog: () =>
      apiRequestWithCache<ProviderCatalogResponse>("/providers/catalog"),
  },
  templates: {
    getAll: (params?: PaginationParams) =>
      apiRequestWithCache<PaginatedResponse<AdminTemplate>>(
        withQuery("/templates", params),
      ),
    getCategories: () => apiRequestWithCache<Category[]>("/templates/categories"),
    getBySlug: (slug: string) =>
      apiRequestWithCache<AdminTemplate>(`/templates/${slug}`),
    pricingPreview: (data: PricingPreviewRequest) =>
      apiRequestWithCache<PricingPreviewResponse>(
        "/templates/pricing-preview",
        {
          method: "POST",
          body: JSON.stringify(data),
        },
      ),
  },
  generations: {
    create: (data: GenerateVideoRequestDto) =>
      apiRequestWithCache<AdminGeneration>(
        "/generations",
        {
          method: "POST",
          body: JSON.stringify(data),
        },
        GENERATION_REQUEST_TIMEOUT_MS,
      ),
    getAll: (params?: PaginationParams) =>
      apiRequestWithCache<PaginatedResponse<AdminGeneration>>(
        withQuery("/generations", params),
      ),
    getSummary: () =>
      apiRequestWithCache<GenerationSummary>("/generations/summary"),
    getById: (id: string) =>
      apiRequestWithCache<AdminGeneration>(`/generations/${id}`),
  },
  uploads: {
    presign: (data: UploadPresignRequest) =>
      apiRequestWithCache<PresignUploadResult>("/uploads/presign", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    complete: (key: string) =>
      apiRequestWithCache<CompleteUploadResult>("/uploads/complete", {
        method: "POST",
        body: JSON.stringify({ key } satisfies UploadCompleteInput),
      }),
  },
  credits: {
    getBalance: () => apiRequestWithCache<{ balance: number }>("/credits/balance"),
  },
  billing: {
    checkout: (data: CreateCheckoutSessionInput) =>
      apiRequestWithCache<CheckoutSessionResponse>("/billing/checkout", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    portal: (returnUrl?: string) =>
      apiRequestWithCache<{ portalUrl: string }>("/billing/portal", {
        method: "POST",
        body: JSON.stringify(returnUrl ? { returnUrl } : {}),
      }),
  },
  subscription: {
    get: () => apiRequestWithCache<UserSubscription>("/user/subscription"),
    checkout: (planId: string) =>
      apiRequestWithCache<CheckoutSessionResponse>("/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ type: "subscription", planId }),
      }),
  },
  creditPacks: {
    getAll: () => apiRequestWithCache<CreditPack[]>("/credit-packs"),
    purchase: (packId: string) =>
      apiRequestWithCache<CheckoutSessionResponse>("/billing/checkout", {
        method: "POST",
        body: JSON.stringify({ type: "credit-pack", creditPackId: packId }),
      }),
  },
  plans: {
    getAll: () => apiRequestWithCache<SubscriptionPlan[]>("/plans"),
  },
  moderation: {
    reports: () =>
      apiRequestWithCache<
        Array<{
          id: string
          storageKey: string
          kind: string
          mimeType: string
          size: number
          moderationStatus: string
          createdAt: string
          owner: string
          reportedAt: string
        }>
      >("/admin/moderation/reports"),
    hideContent: (id: string, reason?: string) =>
      apiRequestWithCache(
        `/admin/moderation/content/${id}/hide`,
        {
          method: "POST",
          body: JSON.stringify({ reason }),
        },
      ),
    suspendUser: (id: string, reason?: string) =>
      apiRequestWithCache(
        `/admin/moderation/users/${id}/suspend`,
        {
          method: "POST",
          body: JSON.stringify({ reason }),
        },
      ),
    restoreUser: (id: string, reason?: string) =>
      apiRequestWithCache(
        `/admin/moderation/users/${id}/restore`,
        {
          method: "POST",
          body: JSON.stringify({ reason }),
        },
      ),
  },
  support: {
    getUserProfile: (id: string) =>
      apiRequestWithCache<{
        id: string
        email: string
        role: string
        status: string
        credits: number
        createdAt: string
        updatedAt: string
      }>(`/admin/support/users/${id}`),
    getUserGenerations: (id: string, limit?: number) =>
      apiRequestWithCache<{
        id: string
        status: string
        templateId: string
        templateVersionId: string
        modelId: string
        creditsReserved: number
        creditsSpent: number
        failureReason: string | null
        createdAt: string
        completedAt: string | null
      }[]>(`/admin/support/users/${id}/generations`, undefined),
    grantCredits: (data: {
      userId: string
      amount: number
      reason: string
    }) =>
      apiRequestWithCache<{ balance: number; adjusted: number }>(
        "/admin/support/credits/grant",
        {
          method: "POST",
          body: JSON.stringify(data),
        },
      ),
  },
}
