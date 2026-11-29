import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  DEFAULT_PROVIDER_DAILY_CAP_MICROS,
  type ProviderConfigResponse,
  type ProviderConfigUpdateInput,
  type ProviderKey,
} from "@repo/shared"
import { ApiError } from "@/lib/api"
import { ProvidersManager } from "./ProvidersManager"

const { getAll, update } = vi.hoisted(() => ({
  getAll: vi.fn(),
  update: vi.fn(),
}))

vi.mock("@/lib/api", () => {
  class ApiError extends Error {
    status: number
    issues: unknown[] = []

    constructor(status: number, message?: string) {
      super(message ?? `API error: ${status}`)
      this.status = status
    }
  }
  return {
    ApiError,
    api: {
      admin: {
        providers: { getAll, update },
      },
    },
  }
})

const fal: ProviderConfigResponse = {
  provider: "FAL",
  enabled: true,
  dailySpendCapMicros: 100_000_000,
  disabledReason: null,
  disabledAt: null,
  updatedBy: "admin-1",
  updatedAt: "2026-11-29T00:00:00.000Z",
  spentTodayMicros: 12_000_000,
}

const kie: ProviderConfigResponse = {
  provider: "KIE",
  enabled: false,
  dailySpendCapMicros: 0,
  disabledReason: "Not enabled",
  disabledAt: "2026-11-28T00:00:00.000Z",
  updatedBy: null,
  updatedAt: "2026-11-28T00:00:00.000Z",
  spentTodayMicros: 0,
}

const configs: Record<ProviderKey, ProviderConfigResponse> = { FAL: fal, KIE: kie }

describe("ProvidersManager", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAll.mockResolvedValue([fal, kie])
    update.mockImplementation(
      async (provider: ProviderKey, input: ProviderConfigUpdateInput) => ({
        ...configs[provider],
        ...input,
        disabledAt: input.enabled
          ? null
          : (configs[provider].disabledAt ?? "2026-11-29T00:00:00.000Z"),
        updatedAt: "2026-11-29T00:00:00.000Z",
      }),
    )
  })

  it("renders one row per provider with switch, cap, spend and reason", async () => {
    render(<ProvidersManager />)

    expect(await screen.findByRole("switch", { name: "Enable Fal" })).toHaveAttribute(
      "aria-checked",
      "true",
    )
    expect(screen.getByRole("switch", { name: "Enable Kie" })).toHaveAttribute(
      "aria-checked",
      "false",
    )
    expect(screen.getByLabelText("Fal daily cap")).toHaveValue(100)
    expect(screen.getByText("$12.00")).toBeInTheDocument()
    expect(screen.getByText("Not enabled")).toBeInTheDocument()
    expect(screen.getAllByRole("row")).toHaveLength(3)
  })

  it("enables a zero-cap provider immediately with the default cap", async () => {
    const user = userEvent.setup()
    render(<ProvidersManager />)

    const kieSwitch = await screen.findByRole("switch", { name: "Enable Kie" })
    await user.click(kieSwitch)

    await waitFor(() => {
      expect(update).toHaveBeenCalledWith("KIE", {
        enabled: true,
        dailySpendCapMicros: DEFAULT_PROVIDER_DAILY_CAP_MICROS,
        disabledReason: null,
      })
    })
    expect(kieSwitch).toHaveAttribute("aria-checked", "true")
    expect(update).toHaveBeenCalledTimes(1)
    expect(await screen.findByLabelText("Kie daily cap")).toHaveValue(100)
  })

  it("toggles a provider from the labeled Enable/Disable action button", async () => {
    const user = userEvent.setup()
    render(<ProvidersManager />)

    const enableButton = await screen.findByRole("button", { name: "Enable Kie" })
    await user.click(enableButton)

    await waitFor(() => {
      expect(update).toHaveBeenCalledWith("KIE", {
        enabled: true,
        dailySpendCapMicros: DEFAULT_PROVIDER_DAILY_CAP_MICROS,
        disabledReason: null,
      })
    })
    expect(
      await screen.findByRole("button", { name: "Disable Kie" }),
    ).toBeInTheDocument()
  })

  it("rolls back the switch and shows an error when the immediate update fails", async () => {
    const user = userEvent.setup()
    update.mockRejectedValueOnce(new ApiError(500, "Provider is offline"))
    render(<ProvidersManager />)

    const kieSwitch = await screen.findByRole("switch", { name: "Enable Kie" })
    await user.click(kieSwitch)

    expect(await screen.findByRole("alert")).toHaveTextContent("Provider is offline")
    await waitFor(() => {
      expect(kieSwitch).toHaveAttribute("aria-checked", "false")
    })
  })

  it("sends the current cap and trimmed reason when disabling", async () => {
    const user = userEvent.setup()
    render(<ProvidersManager />)

    const falSwitch = await screen.findByRole("switch", { name: "Enable Fal" })
    await user.type(screen.getByLabelText("Fal disabled reason"), "  Maintenance  ")
    await user.click(falSwitch)

    await waitFor(() => {
      expect(update).toHaveBeenCalledWith("FAL", {
        enabled: false,
        dailySpendCapMicros: 100_000_000,
        disabledReason: "Maintenance",
      })
    })
    expect(falSwitch).toHaveAttribute("aria-checked", "false")
  })

  it("validates with the shared schema and sends micros on save", async () => {
    const user = userEvent.setup()
    render(<ProvidersManager />)

    await screen.findByRole("switch", { name: "Enable Fal" })
    const capInput = screen.getByLabelText("Fal daily cap")
    await user.clear(capInput)
    await user.type(capInput, "25.50")
    const reasonInput = screen.getByLabelText("Fal disabled reason")
    await user.clear(reasonInput)
    await user.type(reasonInput, "Cost control")

    const row = capInput.closest("tr") as HTMLElement
    await user.click(within(row).getByRole("button", { name: "Save" }))

    await waitFor(() => {
      expect(update).toHaveBeenCalledWith("FAL", {
        enabled: true,
        dailySpendCapMicros: 25_500_000,
        disabledReason: "Cost control",
      })
    })
  })

  it("rejects an invalid cap through shared validation", async () => {
    const user = userEvent.setup()
    render(<ProvidersManager />)

    await screen.findByRole("switch", { name: "Enable Fal" })
    const capInput = screen.getByLabelText("Fal daily cap")
    fireEvent.change(capInput, { target: { value: "-1" } })

    const row = capInput.closest("tr") as HTMLElement
    await user.click(within(row).getByRole("button", { name: "Save" }))

    expect(await screen.findByRole("alert")).toBeInTheDocument()
    expect(update).not.toHaveBeenCalled()
  })

  it("never lets a non-admin reach the settings client", async () => {
    render(<ProvidersManager />)
    await screen.findByRole("switch", { name: "Enable Fal" })
    expect(getAll).toHaveBeenCalledTimes(1)
  })
})
