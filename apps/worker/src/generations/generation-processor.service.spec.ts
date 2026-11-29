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
  generation: { findUnique: vi.fn(), update: vi.fn() },
} as any;

const mockCredits = {} as any;
const mockProviders = {} as any;
const mockOutbox = { createEvent: vi.fn() } as any;
const mockOutputStorage = { uploadVideo: vi.fn().mockResolvedValue("asset-1") } as any;
const mockProviderSpend = {
  assertEnabled: vi.fn(),
  settle: vi.fn(),
  release: vi.fn(),
} as any;

function makeService() {
  return new GenerationProcessorService(
    mockPrisma,
    mockCredits,
    mockProviders,
    mockOutbox,
    mockOutputStorage,
    mockProviderSpend,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  capturedCb = undefined;
  mockPrisma.$transaction = vi.fn(async (cb: any) => {
    capturedCb = cb;
    return cb(mockTx);
  });
  mockPrisma.generation.update.mockResolvedValue({});
  mockPrisma.generation.findUnique.mockResolvedValue({
    id: "gen-1",
    userId: "user-1",
    status: GenerationStatus.FINALIZING,
    attemptFinalizing: 0,
    creditsReserved: 10,
    providerCostMicros: 0,
    watermarked: false,
    inputValuesJson: null,
    templateVersion: {},
    model: {},
  });
  mockOutputStorage.uploadVideo.mockResolvedValue("asset-1");
  mockProviderSpend.assertEnabled.mockResolvedValue(true);
  mockProviderSpend.settle.mockResolvedValue(undefined);
  mockProviderSpend.release.mockResolvedValue(undefined);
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

describe("GenerationProcessorService provider settings", () => {
  function submitGeneration(overrides: Record<string, unknown> = {}) {
    return {
      id: "gen-1",
      userId: "user-1",
      status: GenerationStatus.QUEUED,
      attemptSubmitting: 0,
      providerKey: "FAL",
      providerRequestId: null,
      creditsReserved: 10,
      providerCostMicros: 0,
      watermarked: false,
      inputValuesJson: {},
      templateVersion: { promptTemplate: "hello", inputs: [] },
      model: { modelId: "endpoint-1", capabilities: {} },
      ...overrides,
    };
  }

  it("refunds a queued job when the provider was disabled mid-flight", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue(submitGeneration());
    mockProviderSpend.assertEnabled.mockResolvedValue(false);
    mockProviders.submit = vi.fn();
    const service = makeService();

    await service.processSubmit("gen-1");

    expect(mockProviderSpend.assertEnabled).toHaveBeenCalledWith("FAL");
    expect(mockProviders.submit).not.toHaveBeenCalled();
    expect(mockTx.generation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: GenerationStatus.FAILED,
          failureReason: "PROVIDER_DISABLED",
        }),
      }),
    );
    expect(mockTx.creditTransaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: "REFUND", amount: 10 }),
      }),
    );
    expect(mockProviderSpend.release).toHaveBeenCalledWith(
      "gen-1",
      expect.anything(),
    );
    expect(mockOutbox.createEvent).not.toHaveBeenCalledWith(
      "generation.submit",
      "gen-1",
      expect.anything(),
      expect.anything(),
    );
  });

  it("uses the model endpoint id when polling and settles the reported cost", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue({
      ...submitGeneration(),
      status: GenerationStatus.PROCESSING,
      attemptPolling: 0,
      providerRequestId: "request-1",
    });
    mockProviders.poll = vi.fn().mockResolvedValue({
      status: "COMPLETED",
      outputUrl: "http://provider.example.com/video.mp4",
      costMicros: 1_234,
    });
    const service = makeService();

    await service.processPoll("gen-1");

    expect(mockProviders.poll).toHaveBeenCalledWith(
      "request-1",
      "FAL",
      "endpoint-1",
    );
    expect(mockProviderSpend.settle).toHaveBeenCalledWith("gen-1", 1_234);
    expect(mockOutbox.createEvent).toHaveBeenCalledWith(
      "generation.finalize",
      "gen-1",
      expect.objectContaining({ generationId: "gen-1" }),
      0,
    );
  });

  it("falls back to the estimated cost when finalizing a webhook-only completion", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue({
      ...submitGeneration(),
      status: GenerationStatus.FINALIZING,
      attemptFinalizing: 0,
      providerCostMicros: 7_777,
      inputValuesJson: { _outputUrl: "http://provider.example.com/video.mp4" },
    });
    const service = makeService();

    await service.processFinalize("gen-1");

    expect(mockProviderSpend.settle).toHaveBeenCalledWith(
      "gen-1",
      7_777,
      expect.anything(),
    );
  });
});
