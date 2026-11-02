import { describe, expect, it } from "vitest"
import {
  initialUploadState,
  isAnyUploadBusy,
  isUploadBusy,
  uploadReducer,
} from "./upload-state"

describe("uploadReducer", () => {
  it("tracks progress and completion", () => {
    const started = uploadReducer(initialUploadState, {
      type: "start",
      fileName: "preview.mp4",
    })
    expect(started.status).toBe("uploading")
    expect(isUploadBusy(started)).toBe(true)

    const progress = uploadReducer(started, { type: "progress", progress: 42 })
    expect(progress.progress).toBe(42)

    const done = uploadReducer(progress, {
      type: "done",
      assetId: "asset-1",
      previewUrl: "https://cdn.test/preview.mp4",
    })
    expect(done).toMatchObject({
      status: "done",
      progress: 100,
      assetId: "asset-1",
      previewUrl: "https://cdn.test/preview.mp4",
      error: null,
    })
    expect(isUploadBusy(done)).toBe(false)
  })

  it("clamps progress and ignores progress outside uploads", () => {
    expect(
      uploadReducer(initialUploadState, { type: "progress", progress: 40 })
        .progress,
    ).toBe(0)

    const started = uploadReducer(initialUploadState, {
      type: "start",
      fileName: "poster.png",
    })
    expect(
      uploadReducer(started, { type: "progress", progress: 140 }).progress,
    ).toBe(100)
    expect(
      uploadReducer(started, { type: "progress", progress: -20 }).progress,
    ).toBe(0)
  })

  it("records errors and resets", () => {
    const started = uploadReducer(initialUploadState, {
      type: "start",
      fileName: "poster.png",
    })
    const failed = uploadReducer(started, {
      type: "fail",
      error: "Upload failed",
    })
    expect(failed.status).toBe("error")
    expect(failed.error).toBe("Upload failed")

    expect(uploadReducer(failed, { type: "reset" })).toEqual(initialUploadState)
  })

  it("reports whether any upload is busy", () => {
    const uploading = uploadReducer(initialUploadState, {
      type: "start",
      fileName: "preview.mp4",
    })
    expect(isAnyUploadBusy(initialUploadState, uploading)).toBe(true)
    expect(isAnyUploadBusy(initialUploadState)).toBe(false)
  })
})
