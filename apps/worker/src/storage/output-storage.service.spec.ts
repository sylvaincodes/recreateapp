import { describe, expect, it, beforeEach, vi } from "vitest";
import { Logger } from "@nestjs/common";
import { OutputStorageService } from "./output-storage.service.js";
import { applyWatermark } from "@repo/shared/video";

vi.mock("@repo/shared/video", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@repo/shared/video")>();
  return {
    ...actual,
    applyWatermark: vi.fn(),
  };
});

const mockStorage = {
  presign: vi.fn(),
  complete: vi.fn(),
} as any;

const mockPrisma = {} as any;

function makeService() {
  return new OutputStorageService(mockPrisma, mockStorage);
}

beforeEach(() => {
  vi.resetAllMocks();
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: { get: () => "video/mp4" },
    arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(3)),
    text: vi.fn().mockResolvedValue(""),
  } as any);

  vi.mocked(applyWatermark).mockResolvedValue({
    data: new Uint8Array([1, 2, 3]),
    width: 1080,
    height: 1920,
    layout: {
      overlayWidth: 194,
      overlayHeight: 46,
      overlayX: 54,
      overlayY: 134,
      filter: "filter",
    },
  });

  mockStorage.presign.mockResolvedValue({
    key: "output/2026/11/abc-generation-1.mp4",
    uploadUrl: "http://r2/upload?signature=secret123",
  });
  mockStorage.complete.mockResolvedValue({ assetId: "asset-1" });
});

describe("OutputStorageService.uploadVideo", () => {
  it("applies the shared watermark and uploads only watermarked bytes", async () => {
    const service = makeService();
    const assetId = await service.uploadVideo(
      "user-1",
      "http://fal.example.com/video.mp4",
      "generation-1",
      true,
    );

    expect(vi.mocked(applyWatermark)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(applyWatermark)).toHaveBeenCalledWith(
      expect.objectContaining({
        watermarkPath: expect.any(String),
        input: expect.any(Uint8Array),
      }),
    );
    expect(mockStorage.presign).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: "video/mp4", size: 3 }),
      "user-1",
    );
    expect(mockStorage.complete).toHaveBeenCalledTimes(1);
    expect(assetId).toBe("asset-1");
  });

  it("skips watermarking when not required", async () => {
    const service = makeService();
    await service.uploadVideo(
      "user-1",
      "http://fal.example.com/video.mp4",
      "generation-1",
      false,
    );

    expect(vi.mocked(applyWatermark)).not.toHaveBeenCalled();
    expect(mockStorage.presign).toHaveBeenCalledWith(
      expect.objectContaining({ size: 3 }),
      "user-1",
    );
  });

  it("sends exact bytes as an ArrayBuffer in the PUT body", async () => {
    const service = makeService();
    await service.uploadVideo(
      "user-1",
      "http://fal.example.com/video.mp4",
      "generation-1",
      true,
    );

    const [, putInit] = (globalThis.fetch as any).mock.calls[1] as [
      string,
      RequestInit,
    ];
    expect(putInit.method).toBe("PUT");
    expect(putInit.body).toBeInstanceOf(ArrayBuffer);
    expect(Array.from(new Uint8Array(putInit.body as ArrayBuffer))).toEqual([
      1, 2, 3,
    ]);
  });

  it("logs sanitized PUT failures without the signed URL", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const fetchMock = globalThis.fetch as any;
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => "video/mp4" },
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(3)),
    } as any);
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: { get: () => "text/plain" },
      text: vi.fn().mockResolvedValue("denied signature=secret123"),
    } as any);

    const service = makeService();
    await expect(
      service.uploadVideo(
        "user-1",
        "http://fal.example.com/video.mp4",
        "generation-1",
        false,
      ),
    ).rejects.toThrow("Failed to upload video to R2: 503");

    const logs = warn.mock.calls.flat().join(" ");
    expect(logs).toContain("R2 PUT failed generation=generation-1 status=503");
    expect(logs).toContain("[redacted]");
    expect(logs).not.toContain("secret123");
    expect(logs).not.toContain("http://r2/upload");
    warn.mockRestore();
  });
});
