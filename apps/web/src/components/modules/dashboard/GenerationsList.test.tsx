import userEvent from "@testing-library/user-event"
import { fireEvent, render, screen } from "@testing-library/react"
import type { AdminGeneration } from "@repo/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { GenerationsList } from "./GenerationsList"

const { downloadVideo } = vi.hoisted(() => ({
  downloadVideo: vi.fn(),
}))

vi.mock("@/lib/download-video", () => ({
  downloadVideo,
  videoFileName: () => "singing-mouse.mp4",
}))

const completed: AdminGeneration = {
  id: "generation-1",
  userId: "user-1",
  templateId: "template-1",
  templateVersionId: "version-1",
  status: "COMPLETED",
  modelId: "bytedance/seedance-2-mini",
  providerKey: "KIE",
  creditsReserved: 5,
  creditsSpent: 5,
  inputValuesJson: {
    setting: "on a stage",
    hero: "https://uploads.example.com/hero.png",
  },
  outputAssetId: "asset-1",
  outputUrl: "https://uploads.example.com/video.mp4",
  attemptSubmitting: 1,
  attemptPolling: 1,
  attemptFinalizing: 1,
  createdAt: "2026-11-29T18:54:50.358Z",
  completedAt: "2026-11-29T18:55:50.358Z",
  templateVersion: {
    name: "Singing Mouse",
    modelId: "bytedance/seedance-2-mini",
    durationSeconds: 5,
    creditCost: 5,
  },
  template: { id: "template-1", slug: "singing-mouse" },
}

function renderList() {
  return render(
    <GenerationsList
      generations={[completed]}
      summary={null}
      filter="ALL"
      onFilterChange={vi.fn()}
    />,
  )
}

describe("GenerationsList video actions", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("opens a large video player from the row play action", async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(screen.getByRole("button", { name: "Play video" }))

    expect(screen.getByRole("dialog")).toBeInTheDocument()
    expect(
      screen.getByText("Use the player controls to pause, seek, or go fullscreen."),
    ).toBeInTheDocument()
  })

  it("opens generation details from the row details action", async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(screen.getByRole("button", { name: "View details" }))

    expect(screen.getByText("Generation ID")).toBeInTheDocument()
    expect(screen.getByText("Inputs")).toBeInTheDocument()
    expect(screen.getByText("on a stage")).toBeInTheDocument()
  })

  it("shows the model and provider in the Model column", () => {
    renderList()

    expect(screen.getByText("bytedance/seedance-2-mini")).toBeInTheDocument()
    expect(screen.getByText("KIE")).toBeInTheDocument()
  })

  it("downloads the video directly from the row", async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(screen.getByRole("button", { name: "Download video" }))

    expect(downloadVideo).toHaveBeenCalledWith(
      "https://uploads.example.com/video.mp4",
      "singing-mouse.mp4",
    )
  })

  it("closes the modal with Escape", async () => {
    const user = userEvent.setup()
    renderList()

    await user.click(screen.getByRole("button", { name: "Play video" }))
    expect(screen.getByRole("dialog")).toBeInTheDocument()

    fireEvent.keyDown(window, { key: "Escape" })

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})
