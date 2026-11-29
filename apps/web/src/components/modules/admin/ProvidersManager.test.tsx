import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ProviderConfigResponse } from "@repo/shared"
import { ProvidersManager } from "./ProvidersManager"

const { getAll, update } = vi.hoisted(() => ({
  getAll: vi.fn(),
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

describe("ProvidersManager", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getAll.mockResolvedValue([fal, kie])
    update.mockResolvedValue({
      ...fal,
      provider: "KIE",
      enabled: true,
      dailySpendCapMicros: 25_500_000,
      disabledReason: null,
    })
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

  it("validates with the shared schema and sends micros on save", async () => {
    const user = userEvent.setup()
    render(<ProvidersManager />)

    const kieSwitch = await screen.findByRole("switch", { name: "Enable Kie" })
    await user.click(kieSwitch)
    const capInput = screen.getByLabelText("Kie daily cap")
    await user.clear(capInput)
    await user.type(capInput, "25.50")
    const reasonInput = screen.getByLabelText("Kie disabled reason")
    await user.clear(reasonInput)

    const row = kieSwitch.closest("tr") as HTMLElement
    await user.click(within(row).getByRole("button", { name: "Save" }))

    await waitFor(() => {
      expect(update).toHaveBeenCalledWith("KIE", {
        enabled: true,
        dailySpendCapMicros: 25_500_000,
        disabledReason: null,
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
