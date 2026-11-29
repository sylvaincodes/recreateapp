import { describe, expect, it, beforeEach, vi } from "vitest";
import { Logger } from "@nestjs/common";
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
  mockCredits.refundCredits = vi
    .fn()
    .mockResolvedValue({ balance: 20, refunded: 10 });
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
    expect(mockCredits.refundCredits).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 10, generationId: "gen-1" }),
      expect.anything(),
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

describe("GenerationProcessorService failure logging", () => {
  function submitGeneration(overrides: Record<string, unknown> = {}) {
    return {
      id: "gen-1",
      userId: "user-1",
      status: GenerationStatus.QUEUED,
      attemptSubmitting: 0,
      providerKey: "KIE",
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

  it("includes sanitized diagnostics in the final submit failure log", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    mockPrisma.generation.findUnique.mockResolvedValue(submitGeneration());
    mockProviders.submit = vi.fn().mockResolvedValue({
      requestId: null,
      ambiguous: true,
      errorCode: "PROVIDER_JOB_FAILED",
      diagnostic: {
        code: 200,
        message: "Missing taskId in createTask response. [redacted-data]",
        fields: ["code", "data", "data.state"],
      },
    });
    const service = makeService();

    await service.processSubmit("gen-1");

    const logs = warn.mock.calls.flat().join(" ");
    expect(logs).toContain("Generation gen-1 failed: PROVIDER_JOB_FAILED detail=");
    expect(logs).toContain("code=200");
    expect(logs).toContain("fields=code,data,data.state");
    expect(logs).not.toContain("data:image");
    expect(logs).not.toContain("https://");
    expect(mockTx.generation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: GenerationStatus.FAILED,
          failureReason: "PROVIDER_JOB_FAILED",
        }),
      }),
    );
    warn.mockRestore();
  });

  it("keeps the last sanitized detail when submit retries are exhausted", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const detail = "code=422 msg=[redacted-data] fields=code,msg";
    mockPrisma.generation.findUnique.mockResolvedValue(
      submitGeneration({
        status: GenerationStatus.SUBMITTING,
        attemptSubmitting: 5,
      }),
    );
    const service = makeService();

    await service.processSubmit("gen-1", detail);

    const logs = warn.mock.calls.flat().join(" ");
    expect(logs).toContain(
      `Generation gen-1 failed: PROVIDER_JOB_FAILED detail=${detail}`,
    );
    warn.mockRestore();
  });
});

describe("GenerationProcessorService failure refunds", () => {
  function acceptedGeneration(overrides: Record<string, unknown> = {}) {
    return {
      id: "gen-1",
      userId: "user-1",
      status: GenerationStatus.PROCESSING,
      attemptPolling: 0,
      providerKey: "KIE",
      providerRequestId: "kie-task-1",
      creditsReserved: 10,
      providerCostMicros: 0,
      watermarked: false,
      inputValuesJson: {},
      templateVersion: {},
      model: { modelId: "bytedance/seedance-2-mini" },
      ...overrides,
    };
  }

  it("refunds reserved credits once when an accepted KIE job later fails", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue(acceptedGeneration());
    mockProviders.poll = vi.fn().mockResolvedValue({
      status: "failed",
      error: "provider job failed",
      diagnostic: {
        code: 200,
        message: "width below minimum",
        fields: ["taskId", "failCode"],
      },
    });
    const service = makeService();

    await service.processPoll("gen-1");

    expect(mockCredits.refundCredits).toHaveBeenCalledTimes(1);
    expect(mockCredits.refundCredits).toHaveBeenCalledWith(
      {
        userId: "user-1",
        amount: 10,
        generationId: "gen-1",
        reason: "Generation failed: PROVIDER_JOB_FAILED",
      },
      expect.anything(),
    );
    expect(mockProviderSpend.release).not.toHaveBeenCalled();
  });

  it("does not refund again when a duplicate failure event arrives", async () => {
    const generation = acceptedGeneration();
    mockPrisma.generation.findUnique
      .mockResolvedValueOnce(generation)
      .mockResolvedValueOnce({
        ...generation,
        status: GenerationStatus.FAILED,
      });
    const service = makeService();

    await (service as any).failGeneration("gen-1", "PROVIDER_JOB_FAILED");
    await (service as any).failGeneration("gen-1", "PROVIDER_JOB_FAILED");

    expect(mockCredits.refundCredits).toHaveBeenCalledTimes(1);
  });
});
