import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ProviderModel } from "@repo/shared"
import { ModelsManager } from "./ModelsManager"

const { getPage, getAllPrices, create, update } = vi.hoisted(() => ({
  getPage: vi.fn(),
  getAllPrices: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}))

vi.mock("@/lib/api", () => {
  class ApiError extends Error {
    status = 500
    issues: unknown[] = []
  }
  return {
    ApiError,
    api: {
      admin: {
        models: { getPage, getAll: vi.fn(), create, update },
        prices: { getAll: getAllPrices, create: vi.fn(), update: vi.fn(), delete: vi.fn() },
      },
    },
  }
})

function model(id: string): ProviderModel {
  return {
    id,
    providerKey: "FAL",
    modelId: `fal-ai/${id}`,
    displayName: `Model ${id}`,
    capabilities: {
      mode: "TEXT_TO_VIDEO",
      promptField: "prompt",
      sourceVideoIsArray: false,
      negativePromptField: null,
      aspectRatioField: null,
      durationField: null,
      durationValueType: "number",
      resolutionField: null,
      aspectRatios: [],
      durations: [],
      resolutions: [],
      referenceImagesField: null,
      referenceImagesIsArray: false,
      maxReferenceImages: 0,
      referenceSyntax: null,
      extraParams: null,
      docsUrl: null,
      notes: null,
    },
    isActive: true,
    createdAt: "2026-11-29T00:00:00.000Z",
    updatedAt: "2026-11-29T00:00:00.000Z",
  }
}

describe("ModelsManager pagination", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAllPrices.mockResolvedValue([])
    create.mockResolvedValue(model("created"))
    update.mockResolvedValue(model("updated"))
    getPage.mockImplementation(async ({ cursor }: { cursor?: string; limit: number }) => {
      if (cursor === "page-1-cursor") {
        return { items: [model("11")], nextCursor: null }
      }
      return {
        items: Array.from({ length: 10 }, (_, index) => model(String(index + 1))),
        nextCursor: "page-1-cursor",
      }
    })
  })

  it("loads ten models per page and fetches the next page on demand", async () => {
    render(<ModelsManager />)

    const table = await screen.findByRole("table")
    expect(table).toHaveClass("table-fixed")
    expect(within(table).getByText("Model 1")).toBeInTheDocument()
    expect(screen.getByText("10 models on this page")).toBeInTheDocument()
    await waitFor(() => {
      expect(getPage).toHaveBeenCalledWith({ cursor: undefined, limit: 10 })
    })

    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Next" }))

    await waitFor(() => {
      expect(within(screen.getByRole("table")).getByText("Model 11")).toBeInTheDocument()
    })
    await waitFor(() => {
      expect(getPage).toHaveBeenCalledWith({
        cursor: "page-1-cursor",
        limit: 10,
      })
    })
  })

  it("filters by provider from the first page", async () => {
    render(<ModelsManager />)

    await screen.findByRole("table")
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText("Provider"), "KIE")

    await waitFor(() => {
      expect(getPage).toHaveBeenCalledWith({
        cursor: undefined,
        limit: 10,
        provider: "KIE",
      })
    })
  })
})
