import { describe, expect, it } from "vitest"
import {
  aspectRatioFromDimensions,
  ceilVideoDurationSec,
  detectedDurationForAsset,
} from "./read-video-duration"

describe("ceilVideoDurationSec", () => {
  it("rounds fractional durations up", () => {
    expect(ceilVideoDurationSec(8.2)).toBe(9)
    expect(ceilVideoDurationSec(7.01)).toBe(8)
  })

  it("keeps whole-second durations", () => {
    expect(ceilVideoDurationSec(8)).toBe(8)
  })

  it("rejects missing, invalid, and non-positive durations", () => {
    expect(ceilVideoDurationSec(Number.NaN)).toBeNull()
    expect(ceilVideoDurationSec(Number.POSITIVE_INFINITY)).toBeNull()
    expect(ceilVideoDurationSec(Number.NEGATIVE_INFINITY)).toBeNull()
    expect(ceilVideoDurationSec(0)).toBeNull()
    expect(ceilVideoDurationSec(-4)).toBeNull()
  })
})

describe("detectedDurationForAsset", () => {
  it("returns the duration when the uploaded asset is still current", () => {
    expect(detectedDurationForAsset(8, "asset-1", "asset-1")).toBe(8)
  })

  it("ignores failed detection", () => {
    expect(detectedDurationForAsset(null, "asset-1", "asset-1")).toBeNull()
  })

  it("ignores a superseded upload", () => {
    expect(detectedDurationForAsset(8, "asset-2", "asset-1")).toBeNull()
  })
})

describe("aspectRatioFromDimensions", () => {
  it("reduces common portrait and landscape dimensions", () => {
    expect(aspectRatioFromDimensions(1080, 1920)).toBe("9:16")
    expect(aspectRatioFromDimensions(1920, 1080)).toBe("16:9")
    expect(aspectRatioFromDimensions(1080, 1080)).toBe("1:1")
  })

  it("reduces uncommon dimensions by their greatest common divisor", () => {
    expect(aspectRatioFromDimensions(720, 1280)).toBe("9:16")
    expect(aspectRatioFromDimensions(1000, 1500)).toBe("2:3")
  })

  it("rejects missing, invalid, and non-positive dimensions", () => {
    expect(aspectRatioFromDimensions(0, 1920)).toBeNull()
    expect(aspectRatioFromDimensions(1080, -1920)).toBeNull()
    expect(aspectRatioFromDimensions(Number.NaN, 1920)).toBeNull()
    expect(aspectRatioFromDimensions(1080, Number.POSITIVE_INFINITY)).toBeNull()
  })
})
