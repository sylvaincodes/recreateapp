import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { downloadVideo, videoFileName } from "./download-video"

describe("videoFileName", () => {
  it("builds a readable file name from template, date, and id", () => {
    expect(
      videoFileName({
        id: "90d55c0e-748a-4932-b649-bb81c8dd29b8",
        templateVersion: { name: "Singing Mouse!" },
        createdAt: "2026-11-29T18:54:50.358Z",
      }),
    ).toBe("singing-mouse-2026-11-29-90d55c0e.mp4")
  })

  it("falls back when metadata is missing", () => {
    expect(videoFileName({})).toBe("video.mp4")
  })
})

describe("downloadVideo", () => {
  let captured: { href: string; download: string } | null
  let createObjectURL: ReturnType<typeof vi.fn>
  let revokeObjectURL: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    captured = null

    createObjectURL = vi.fn(() => "blob:video")
    revokeObjectURL = vi.fn()
    Object.defineProperty(URL, "createObjectURL", {
      value: createObjectURL,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(URL, "revokeObjectURL", {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    })

    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      function (this: HTMLAnchorElement) {
        captured = { href: this.href, download: this.download }
      },
    )
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        blob: vi.fn().mockResolvedValue(new Blob(["video"])),
      }),
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it("downloads a blob with the given filename", async () => {
    await downloadVideo(
      "https://uploads.example.com/video.mp4",
      "my-video.mp4",
    )

    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(captured).toMatchObject({
      href: "blob:video",
      download: "my-video.mp4",
    })
    vi.advanceTimersByTime(60_000)
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:video")
  })

  it("opens the video in a new tab when the blob download fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null)

    await downloadVideo(
      "https://uploads.example.com/video.mp4",
      "my-video.mp4",
    )

    expect(openSpy).toHaveBeenCalledWith(
      "https://uploads.example.com/video.mp4",
      "_blank",
      "noopener,noreferrer",
    )
  })
})
