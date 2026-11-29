import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  DEFAULT_REFERENCE_IMAGE_LIMITS,
  describeReferenceImageLimits,
} from "@repo/shared"
import { ImageUpload } from "./ImageUpload"

const { presign, complete } = vi.hoisted(() => ({
  presign: vi.fn(),
  complete: vi.fn(),
}))

vi.mock("@/lib/api", () => ({
  api: {
    uploads: { presign, complete },
  },
}))

function stubDimensions(width: number, height: number) {
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({
      width,
      height,
      close: vi.fn(),
    }),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  presign.mockResolvedValue({
    key: "reference_image/2026/11/hero.png",
    uploadUrl: "https://signed.example.com/put",
    publicUrl: "https://uploads.example.com/reference_image/2026/11/hero.png",
    expiresIn: 600,
  })
  complete.mockResolvedValue({
    assetId: "asset-1",
    key: "reference_image/2026/11/hero.png",
    publicUrl: "https://uploads.example.com/reference_image/2026/11/hero.png",
    size: 1000,
    contentType: "image/png",
    width: 600,
    height: 400,
    format: "png",
  })
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }))
  stubDimensions(600, 400)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("ImageUpload", () => {
  it("shows the shared model limits and has no URL paste input", () => {
    render(
      <ImageUpload
        value={null}
        onChange={vi.fn()}
        modelId="bytedance/seedance-2-mini"
        limits={DEFAULT_REFERENCE_IMAGE_LIMITS}
      />,
    )

    expect(
      screen.getByText(describeReferenceImageLimits(DEFAULT_REFERENCE_IMAGE_LIMITS)),
    ).toBeInTheDocument()
    expect(screen.queryByPlaceholderText("Paste image URL")).toBeNull()
    expect(screen.queryByText(/Use a public http/)).toBeNull()
  })

  it("uploads a file through our storage and returns the public URL", async () => {
    const onChange = vi.fn()
    const { container } = render(
      <ImageUpload
        value={null}
        onChange={onChange}
        modelId="bytedance/seedance-2-mini"
        limits={DEFAULT_REFERENCE_IMAGE_LIMITS}
      />,
    )
    const user = userEvent.setup()
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement

    await user.upload(
      input,
      new File(["png"], "hero.png", { type: "image/png" }),
    )

    await waitFor(() => {
      expect(presign).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "reference_image",
          modelId: "bytedance/seedance-2-mini",
          contentType: "image/png",
        }),
      )
    })
    await waitFor(() => {
      expect(complete).toHaveBeenCalledWith("reference_image/2026/11/hero.png")
    })
    expect(fetch).toHaveBeenCalledWith(
      "https://signed.example.com/put",
      expect.objectContaining({ method: "PUT" }),
    )
    expect(onChange).toHaveBeenCalledWith(
      "https://uploads.example.com/reference_image/2026/11/hero.png",
    )
  })

  it("rejects an undersized image before requesting a presigned URL", async () => {
    stubDimensions(202, 264)
    const onChange = vi.fn()
    const { container } = render(
      <ImageUpload
        value={null}
        onChange={onChange}
        modelId="bytedance/seedance-2-mini"
        limits={DEFAULT_REFERENCE_IMAGE_LIMITS}
      />,
    )
    const user = userEvent.setup()
    const input = container.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement

    await user.upload(
      input,
      new File(["png"], "hero.png", { type: "image/png" }),
    )

    expect(
      await screen.findByText(/Reference image width must be between/),
    ).toBeInTheDocument()
    expect(presign).not.toHaveBeenCalled()
    expect(complete).not.toHaveBeenCalled()
    expect(onChange).toHaveBeenCalledWith(null)
  })
})
