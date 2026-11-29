import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ProviderModel } from "@repo/shared"
import { TemplateForm } from "./TemplateForm"

const { push, create, update, getAllModels, getCatalog } = vi.hoisted(() => ({
  push: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  getAllModels: vi.fn(),
  getCatalog: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}))

vi.mock("@/lib/admin-upload", () => ({
  uploadAdminAsset: vi.fn(),
}))

vi.mock("@/lib/api", () => {
  class ApiError extends Error {
    status: number
    issues: unknown[]
    suggestion?: string

    constructor(status: number, message?: string) {
      super(message || `API error: ${status}`)
      this.status = status
      this.issues = []
    }
  }

  return {
    ApiError,
    api: {
      providers: { getCatalog },
      admin: {
        models: { getAll: getAllModels },
        categories: { getAll: vi.fn().mockResolvedValue([]) },
        assets: { getById: vi.fn() },
        templates: { create, update },
      },
    },
  }
})

const model: ProviderModel = {
  id: "11111111-1111-4111-8111-111111111111",
  providerKey: "FAL",
  modelId: "fal-ai/test",
  displayName: "Test Model",
  isActive: true,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  capabilities: {
    mode: "VIDEO_TO_VIDEO",
    promptField: "prompt",
    sourceVideoIsArray: false,
    durationValueType: "number",
    aspectRatios: ["9:16"],
    durations: [5, 10],
    resolutions: ["1080p"],
    referenceSyntax: {
      token: "@Image{n}",
      startIndex: 1,
      requiresMention: true,
    },
    maxReferenceImages: 4,
  },
}

describe("TemplateForm", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAllModels.mockResolvedValue([model])
    getCatalog.mockResolvedValue({
      enabledProviders: ["FAL"],
      prices: [],
    })
  })

  it("shows an error summary instead of silently doing nothing", async () => {
    const user = userEvent.setup()
    render(<TemplateForm mode="create" session={null} />)

    await screen.findByRole("option", { name: /Test Model/ })
    await user.click(screen.getByRole("button", { name: "Create Template" }))
    await waitFor(() => {
      expect(
        screen.getByText(/Please fix the highlighted fields before saving/),
      ).toBeInTheDocument()
    })
    expect(create).not.toHaveBeenCalled()
  })

  it("does not preselect a model for a new template", async () => {
    render(<TemplateForm mode="create" session={null} />)

    const option = await screen.findByRole("option", { name: /Test Model/ })
    const select = option.closest("select") as HTMLSelectElement
    await waitFor(() => expect(select.value).toBe(""))
  })

  it("hides models whose provider is disabled", async () => {
    const kieModel: ProviderModel = {
      ...model,
      id: "22222222-2222-4222-8222-222222222222",
      providerKey: "KIE",
      displayName: "Kie Model",
      modelId: "kie/test",
    }
    getAllModels.mockResolvedValue([model, kieModel])
    getCatalog.mockResolvedValue({
      enabledProviders: ["FAL"],
      prices: [],
    })

    render(<TemplateForm mode="create" session={null} />)

    await screen.findByRole("option", { name: /Test Model/ })
    expect(screen.queryByRole("option", { name: /Kie Model/ })).toBeNull()
  })

  it("groups enabled models by provider and shows picker details", async () => {
    const kieModel: ProviderModel = {
      ...model,
      id: "22222222-2222-4222-8222-222222222222",
      providerKey: "KIE",
      displayName: "Kie Model",
      modelId: "kie/test",
    }
    getAllModels.mockResolvedValue([model, kieModel])
    getCatalog.mockResolvedValue({
      enabledProviders: ["FAL", "KIE"],
      prices: [
        {
          modelId: model.id,
          pricingType: "PER_SECOND",
          pricePerUnitMicros: 400,
          audio: true,
          effectiveTo: null,
        },
      ],
    })

    render(<TemplateForm mode="create" session={null} />)

    const falOption = await screen.findByRole("option", { name: /Test Model/ })
    expect(screen.getByRole("option", { name: /Kie Model/ })).toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Fal" })).toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Kie" })).toBeInTheDocument()
    expect(falOption.textContent).toContain("$0.0004/s")
    expect(falOption.textContent).toContain("max 10s")
  })

  it("auto-generates the slug from the template name", async () => {
    const user = userEvent.setup()
    render(<TemplateForm mode="create" session={null} />)

    await screen.findByRole("option", { name: /Test Model/ })
    await user.type(screen.getByPlaceholderText("Ocean Wave Cinematic"), "Ocean Wave")

    await waitFor(() => {
      expect(screen.getByPlaceholderText("ocean-wave-cinematic")).toHaveValue(
        "ocean-wave",
      )
    })
  })
})
