import { describe, expect, it, beforeEach, vi } from "vitest";
import { GenerationProcessorService } from "./generation-processor.service.js";
import { GenerationStatus } from "@prisma/client";

const mockTx = {
  generation: { update: vi.fn().mockResolvedValue({}) },
  creditTransaction: { create: vi.fn().mockResolvedValue({}) },
  auditLog: { create: vi.fn().mockResolvedValue({}) },
};

let capturedCb: ((tx: any) => Promise<unknown>) | undefined;

const mockPrisma = {
  generation: { findUnique: vi.fn() },
} as any;

const mockCredits = {} as any;
const mockProviders = {} as any;
const mockOutbox = { createEvent: vi.fn() } as any;
const mockOutputStorage = { uploadVideo: vi.fn().mockResolvedValue("asset-1") } as any;

function makeService() {
  return new GenerationProcessorService(
    mockPrisma,
    mockCredits,
    mockProviders,
    mockOutbox,
    mockOutputStorage,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  capturedCb = undefined;
  mockPrisma.$transaction = vi.fn(async (cb: any) => {
    capturedCb = cb;
    return cb(mockTx);
  });
  mockPrisma.generation.findUnique.mockResolvedValue({
    id: "gen-1",
    userId: "user-1",
    status: GenerationStatus.FINALIZING,
    attemptFinalizing: 0,
    creditsReserved: 10,
    watermarked: false,
    inputValuesJson: null,
    templateVersion: {},
    model: {},
  });
  mockOutputStorage.uploadVideo.mockResolvedValue("asset-1");
});

describe("GenerationProcessorService.processFinalize", () => {
  it("passes the stored watermarked flag to output storage", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue({
      id: "gen-1",
      userId: "user-1",
      status: GenerationStatus.FINALIZING,
      attemptFinalizing: 0,
      creditsReserved: 10,
      watermarked: true,
      inputValuesJson: { _outputUrl: "http://clean.example.com/video.mp4", note: "x" },
      templateVersion: {},
      model: {},
    });

    const service = makeService();
    await service.processFinalize("gen-1");

    expect(mockOutputStorage.uploadVideo).toHaveBeenCalledWith(
      "user-1",
      "http://clean.example.com/video.mp4",
      "gen-1",
      true,
    );
  });

  it("does not watermark when the stored flag is false", async () => {
    const service = makeService();
    await service.processFinalize("gen-1");

    expect(mockOutputStorage.uploadVideo).toHaveBeenCalledWith(
      "user-1",
      "",
      "gen-1",
      false,
    );
  });

  it("scrubs _outputUrl when completing a watermarked generation", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue({
      id: "gen-1",
      userId: "user-1",
      status: GenerationStatus.FINALIZING,
      attemptFinalizing: 0,
      creditsReserved: 10,
      watermarked: true,
      inputValuesJson: { _outputUrl: "http://clean.example.com/video.mp4", note: "x" },
      templateVersion: {},
      model: {},
    });

    const service = makeService();
    await service.processFinalize("gen-1");

    expect(capturedCb).toBeDefined();
    await capturedCb!(mockTx);
    expect(mockTx.generation.update).toHaveBeenCalledWith({
      where: { id: "gen-1" },
      data: {
        status: GenerationStatus.COMPLETED,
        outputAssetId: "asset-1",
        creditsSpent: 10,
        completedAt: expect.any(Date),
        attemptFinalizing: 1,
        inputValuesJson: { note: "x" },
      },
    });
  });

  it("does not set inputValuesJson when it was null", async () => {
    const service = makeService();
    await service.processFinalize("gen-1");

    expect(capturedCb).toBeDefined();
    await capturedCb!(mockTx);
    expect(mockTx.generation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.not.objectContaining({ inputValuesJson: expect.anything() }),
      }),
    );
  });

  it("does nothing when the generation is not finalizing", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue({
      id: "gen-1",
      userId: "user-1",
      status: GenerationStatus.PROCESSING,
      attemptFinalizing: 0,
      creditsReserved: 10,
      watermarked: false,
      inputValuesJson: null,
      templateVersion: {},
      model: {},
    });

    const service = makeService();
    await service.processFinalize("gen-1");

    expect(mockOutputStorage.uploadVideo).not.toHaveBeenCalled();
  });
});
