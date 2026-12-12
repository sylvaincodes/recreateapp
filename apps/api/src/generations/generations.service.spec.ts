import { describe, expect, it, beforeEach, vi } from "vitest";
import { BadRequestException, Logger, ServiceUnavailableException } from "@nestjs/common";
import { GenerationsService } from "./generations.service.js";
import { GenerationStatus } from "@prisma/client";
import { PROVIDER_UNAVAILABLE_MESSAGE } from "@repo/shared";
import { CreditsService } from "../credits/credits.service.js";
import { StorageService } from "../storage/storage.service.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { ModelsService } from "../models/models.service.js";
import { PricingSettingsService } from "../pricing-settings/pricing-settings.service.js";
import { MarkupOverridesService } from "../markup-overrides/markup-overrides.service.js";
import { SubscriptionsService } from "../subscriptions/subscriptions.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  applyWatermark,
  createVideoProviderRegistry,
  MockVideoAdapter,
  VideoProviderError,
  type VideoProviderRegistry,
} from "@repo/shared/video";

vi.mock("@repo/shared/video", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@repo/shared/video")>();
  return {
    ...actual,
    applyWatermark: vi.fn(),
  };
});

const mockPrisma = {
  template: { findUnique: vi.fn() },
  generation: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  asset: { findUnique: vi.fn(), findFirst: vi.fn() },
} as unknown as PrismaService;

const mockCredits = { reserveCredits: vi.fn(), refundCredits: vi.fn() } as unknown as CreditsService;
const mockStorage = {
  presign: vi.fn(),
  presignReferenceImage: vi.fn(),
  complete: vi.fn(),
  publicUrlForKey: vi.fn(),
  storageKeyFromPublicUrl: vi.fn(),
} as unknown as StorageService;
const mockAuditLogs = { log: vi.fn() } as unknown as AuditLogsService;
const mockModels = { getById: vi.fn() } as unknown as ModelsService;
const mockPricingSettings = { getCurrent: vi.fn() } as unknown as PricingSettingsService;
const mockMarkupOverrides = { getForModel: vi.fn() } as unknown as MarkupOverridesService;
const mockSubscriptions = { hasPaidSubscriptionInGoodStanding: vi.fn() } as unknown as SubscriptionsService;
const mockProviderConfigs = { assertAvailable: vi.fn() } as any;
const mockReservations = {
  reserve: vi.fn(),
  settle: vi.fn(),
  release: vi.fn(),
} as any;

function makeService(
  providers: VideoProviderRegistry = createVideoProviderRegistry([
    new MockVideoAdapter({ providerKey: "FAL" }),
  ]),
) {
  return new GenerationsService(
    mockPrisma,
    mockCredits,
    mockStorage,
    mockAuditLogs,
    mockModels,
    mockPricingSettings,
    mockMarkupOverrides,
    mockSubscriptions,
    providers,
    mockProviderConfigs,
    mockReservations,
  );
}

const template = {
  id: "template-1",
  slug: "free-template",
  status: "PUBLISHED",
  publishedVersion: {
  id: "version-1",
  modelId: "model-1",
  accessLevel: "FREE" as const,
  resolution: null,
  durationSec: 5,
  negativePrompt: null,
  inputs: [{ key: "name", type: "TEXT" }],
  promptTemplate: "hello {{name}}",
  model: { prices: [] },
  },
};

const model = {
  id: "model-1",
  modelId: "fal-model",
  providerKey: "FAL",
  displayName: "Model",
  isActive: true,
  capabilities: {},
};

const createdGeneration = {
  id: "generation-1",
  userId: "user-1",
  templateId: "template-1",
  templateVersionId: "version-1",
  modelId: "model-1",
  status: GenerationStatus.QUEUED,
  watermarked: false,
  providerKey: "FAL",
  creditsReserved: 0,
  creditsSpent: 0,
  providerCostMicros: 0,
  customerPriceMicros: 0,
  creditsPerUsd: 100,
  markupPercent: 30,
  pricingSnapshot: {},
  inputValuesJson: { name: "x" },
  idempotencyKey: undefined,
  attemptSubmitting: 0,
  attemptPolling: 0,
  attemptFinalizing: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
  completedAt: null,
  outputAssetId: null,
  outputAsset: null,
  failureReason: null,
  template,
  templateVersion: template.publishedVersion,
  model,
};

beforeEach(() => {
  vi.resetAllMocks();
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    headers: { get: () => "video/mp4" },
    arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(0)),
  } as any);

  mockPrisma.template.findUnique.mockResolvedValue(template);
  mockPrisma.generation.findMany.mockResolvedValue([]);
  mockPrisma.generation.create.mockResolvedValue(createdGeneration);
  mockPrisma.generation.update.mockResolvedValue(createdGeneration);
  mockProviderConfigs.assertAvailable.mockResolvedValue(undefined);
  mockReservations.reserve.mockResolvedValue(true);
  mockReservations.settle.mockResolvedValue(undefined);
  mockReservations.release.mockResolvedValue(undefined);
  mockModels.getById.mockResolvedValue(model);
  mockPricingSettings.getCurrent.mockResolvedValue(null);
  mockMarkupOverrides.getForModel.mockResolvedValue(null);
  mockAuditLogs.log.mockResolvedValue(undefined);
  (mockStorage as any).storageKeyFromPublicUrl.mockImplementation(
    (url: unknown) =>
      typeof url === "string" && url.startsWith("https://uploads.example.com/")
        ? url.slice("https://uploads.example.com/".length)
        : null,
  );
  (mockPrisma.asset as any).findFirst.mockResolvedValue({
    mimeType: "image/png",
    size: 1000,
    width: 600,
    height: 400,
    format: "png",
    moderationStatus: "PENDING",
  });
});

describe("GenerationsService watermark eligibility", () => {
  it("does not watermark admin test generations", async () => {
    mockSubscriptions.hasPaidSubscriptionInGoodStanding.mockResolvedValue(false);

    const service = makeService();
    await service.createGeneration({
      userId: "user-1",
      templateId: "template-1",
      inputValues: { name: "x" },
      role: "ADMIN",
    });

    expect(mockPrisma.generation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ watermarked: false }),
      }),
    );
  });

  it("watermarks free users without a paid subscription", async () => {
    mockSubscriptions.hasPaidSubscriptionInGoodStanding.mockResolvedValue(false);

    const service = makeService();
    await service.createGeneration({
      userId: "user-1",
      templateId: "template-1",
      inputValues: { name: "x" },
      role: "USER",
    });

    expect(mockPrisma.generation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ watermarked: true }),
      }),
    );
  });

  it("does not watermark users with a paid subscription in good standing", async () => {
    mockSubscriptions.hasPaidSubscriptionInGoodStanding.mockResolvedValue(true);

    const service = makeService();
    await service.createGeneration({
      userId: "user-1",
      templateId: "template-1",
      inputValues: { name: "x" },
      role: "USER",
    });

    expect(mockPrisma.generation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ watermarked: false }),
      }),
    );
  });
});

describe("GenerationsService reference media validation", () => {
  const imageTemplate = {
    ...template,
    publishedVersion: {
      ...template.publishedVersion,
      promptTemplate: "Recreate @hero",
      inputs: [
        {
          key: "hero",
          type: "IMAGE",
          mapsTo: "REFERENCE_IMAGE",
          required: true,
        },
      ],
    },
  };

  const imageModel = {
    ...model,
    capabilities: {
      maxReferenceImages: 1,
      referenceSyntax: { token: "@Image {n}", startIndex: 1 },
    },
  };

  beforeEach(() => {
    mockPrisma.template.findUnique.mockResolvedValue(imageTemplate);
    mockModels.getById.mockResolvedValue(imageModel);
  });

  it("rejects URLs outside our storage before reserving credits", async () => {
    const service = makeService();

    await expect(
      service.createGeneration({
        userId: "user-1",
        templateId: "template-1",
        inputValues: { hero: "data:image/png;base64,AAAA" },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockReservations.reserve).not.toHaveBeenCalled();
    expect(mockCredits.reserveCredits).not.toHaveBeenCalled();
    expect(mockPrisma.generation.create).not.toHaveBeenCalled();
  });

  it("rejects an uploaded image below the model limits before reserving credits", async () => {
    (mockPrisma.asset as any).findFirst.mockResolvedValue({
      mimeType: "image/png",
      size: 1000,
      width: 202,
      height: 264,
      format: "png",
      moderationStatus: "PENDING",
    });
    const service = makeService();

    await expect(
      service.createGeneration({
        userId: "user-1",
        templateId: "template-1",
        inputValues: { hero: "https://uploads.example.com/hero.png" },
        role: "ADMIN",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockReservations.reserve).not.toHaveBeenCalled();
    expect(mockCredits.reserveCredits).not.toHaveBeenCalled();
    expect(mockPrisma.generation.create).not.toHaveBeenCalled();
  });

  it("accepts uploaded assets from our storage", async () => {
    const service = makeService();

    await service.createGeneration({
      userId: "user-1",
      templateId: "template-1",
      inputValues: { hero: "https://uploads.example.com/hero.png" },
    });

    expect(mockPrisma.generation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          inputValuesJson: { hero: "https://uploads.example.com/hero.png" },
        }),
      }),
    );
  });

  it("accepts an asset owned by the auth user id", async () => {
    const service = makeService();

    await service.createGeneration({
      userId: "profile-1",
      authUserId: "auth-1",
      templateId: "template-1",
      inputValues: { hero: "https://uploads.example.com/hero.png" },
    });

    expect(mockPrisma.asset.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          storageKey: "hero.png",
          owner: { in: ["profile-1", "auth-1"] },
        },
      }),
    );
  });
});

describe("GenerationsService input defaults", () => {
  function templateWithInputs(
    inputs: Array<Record<string, unknown>>,
    promptTemplate = "hello {{name}}",
  ) {
    return {
      ...template,
      publishedVersion: {
        ...template.publishedVersion,
        inputs,
        promptTemplate,
      },
    };
  }

  it("rejects a missing required value before reserving credits", async () => {
    mockPrisma.template.findUnique.mockResolvedValue(
      templateWithInputs([{ key: "name", type: "TEXT", required: true }]),
    );
    const service = makeService();

    await expect(
      service.createGeneration({
        userId: "user-1",
        templateId: "template-1",
        inputValues: {},
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(mockReservations.reserve).not.toHaveBeenCalled();
    expect(mockCredits.reserveCredits).not.toHaveBeenCalled();
    expect(mockPrisma.generation.create).not.toHaveBeenCalled();
  });

  it("fills an optional default into the persisted input values", async () => {
    mockPrisma.template.findUnique.mockResolvedValue(
      templateWithInputs([
        {
          key: "name",
          type: "TEXT",
          required: false,
          config: { defaultValue: "a smiling dentist" },
        },
      ]),
    );
    const service = makeService();

    await service.createGeneration({
      userId: "user-1",
      templateId: "template-1",
      inputValues: {},
    });

    expect(mockPrisma.generation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          inputValuesJson: { name: "a smiling dentist" },
        }),
      }),
    );
  });

  it("fills a required default instead of rejecting the request", async () => {
    mockPrisma.template.findUnique.mockResolvedValue(
      templateWithInputs([
        {
          key: "name",
          type: "TEXT",
          required: true,
          config: { defaultValue: "default subject" },
        },
      ]),
    );
    const service = makeService();

    await service.createGeneration({
      userId: "user-1",
      templateId: "template-1",
      inputValues: {},
    });

    expect(mockPrisma.generation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          inputValuesJson: { name: "default subject" },
        }),
      }),
    );
  });

  it("does not overwrite a supplied value with the default", async () => {
    mockPrisma.template.findUnique.mockResolvedValue(
      templateWithInputs([
        {
          key: "name",
          type: "TEXT",
          required: false,
          config: { defaultValue: "example" },
        },
      ]),
    );
    const service = makeService();

    await service.createGeneration({
      userId: "user-1",
      templateId: "template-1",
      inputValues: { name: "custom" },
    });

    expect(mockPrisma.generation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ inputValuesJson: { name: "custom" } }),
      }),
    );
  });

  it("never replaces a submitted image with a configured default", async () => {
    mockPrisma.template.findUnique.mockResolvedValue(
      templateWithInputs([
        {
          key: "hero",
          type: "IMAGE",
          mapsTo: "REFERENCE_IMAGE",
          required: true,
          config: { defaultValue: "https://uploads.example.com/other.png" },
        },
      ], "Recreate @hero"),
    );
    mockModels.getById.mockResolvedValue({
      ...model,
      capabilities: {
        maxReferenceImages: 1,
        referenceSyntax: { token: "@Image {n}", startIndex: 1 },
      },
    });
    const service = makeService();

    await service.createGeneration({
      userId: "user-1",
      templateId: "template-1",
      inputValues: { hero: "https://uploads.example.com/hero.png" },
    });

    expect(mockPrisma.generation.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          inputValuesJson: { hero: "https://uploads.example.com/hero.png" },
        }),
      }),
    );
  });

  it("compiles the resolved values into the provider prompt", async () => {
    const adapter = new MockVideoAdapter({ providerKey: "FAL" });
    const submit = vi.spyOn(adapter, "submit");
    mockPrisma.generation.findUnique.mockResolvedValue({
      ...createdGeneration,
      status: GenerationStatus.QUEUED,
      inputValuesJson: { name: "a smiling dentist" },
      templateVersion: {
        ...template.publishedVersion,
        inputs: [
          {
            key: "name",
            type: "TEXT",
            required: false,
            config: { defaultValue: "a smiling dentist" },
          },
        ],
        promptTemplate: "hello {{name}}",
      },
    });
    const service = makeService(createVideoProviderRegistry([adapter]));

    await (service as any).processGeneration("generation-1");

    expect(submit).toHaveBeenCalledWith(
      expect.objectContaining({ compiledPrompt: "hello a smiling dentist" }),
    );
  });
});

describe("GenerationsService response sanitization", () => {
  it("strips internal output URL from inputValuesJson", () => {
    const service = makeService();
    const sanitized = (service as any).stripInternalInputValues({
      name: "x",
      _outputUrl: "http://clean.example.com/video.mp4",
    });

    expect(sanitized).toEqual({ name: "x" });
  });

  it("returns non-object input values unchanged", () => {
    const service = makeService();
    expect((service as any).stripInternalInputValues(null)).toBeNull();
    expect((service as any).stripInternalInputValues("string")).toBe("string");
  });
});

describe("GenerationsService uploadVideoToR2", () => {
  beforeEach(() => {
    const mockApplyWatermark = vi.mocked(applyWatermark);
    mockApplyWatermark.mockResolvedValue({
      data: new Uint8Array([104, 105]),
      width: 720,
      height: 1280,
      layout: { overlayWidth: 130, overlayHeight: 31, overlayX: 36, overlayY: 90, filter: "filter" },
    });
    mockStorage.presign.mockResolvedValue({
      key: "output/2026/11/abc-generation-1.mp4",
      uploadUrl: "http://r2/upload?signature=secret123",
    });
    mockStorage.complete.mockResolvedValue({ assetId: "asset-1" });
  });

  it("uploads watermarked video and only exposes asset", async () => {
    const service = makeService();
    const assetId = await (service as any).uploadVideoToR2(
      "user-1",
      "http://fal.example.com/video.mp4",
      "generation-1",
      true,
    );

    expect(vi.mocked(applyWatermark)).toHaveBeenCalledTimes(1);
    expect(mockStorage.presign).toHaveBeenCalledWith(
      expect.objectContaining({ contentType: "video/mp4", size: 2 }),
      "user-1",
    );
    expect(mockStorage.complete).toHaveBeenCalledTimes(1);
    expect(assetId).toBe("asset-1");
  });

  it("skips watermarking when not required", async () => {
    const service = makeService();
    await (service as any).uploadVideoToR2(
      "user-1",
      "http://fal.example.com/video.mp4",
      "generation-1",
      false,
    );

    expect(vi.mocked(applyWatermark)).not.toHaveBeenCalled();
    expect(mockStorage.presign).toHaveBeenCalledWith(
      expect.objectContaining({ size: 0 }),
      "user-1",
    );
  });

  it("sends exact watermarked bytes as an ArrayBuffer in the PUT body", async () => {
    const service = makeService();
    await (service as any).uploadVideoToR2(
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
      104, 105,
    ]);
  });

  it("logs sanitized PUT failures without the signed URL", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const fetchMock = globalThis.fetch as any;
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => "video/mp4" },
      arrayBuffer: vi.fn().mockResolvedValue(new ArrayBuffer(2)),
      text: vi.fn().mockResolvedValue(""),
    } as any);
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 503,
      headers: { get: () => "text/plain" },
      text: vi.fn().mockResolvedValue("denied signature=secret123"),
    } as any);

    const service = makeService();
    await expect(
      (service as any).uploadVideoToR2(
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

describe("GenerationsService provider selection", () => {
  function queuedGeneration(overrides: Record<string, unknown> = {}) {
    return {
      ...createdGeneration,
      status: GenerationStatus.QUEUED,
      creditsReserved: 50,
      ...overrides,
    };
  }

  it("fails and refunds an unregistered provider without falling back", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue(
      queuedGeneration({ providerKey: "KIE" }),
    );
    const falAdapter = new MockVideoAdapter({ providerKey: "FAL" });
    const submit = vi.spyOn(falAdapter, "submit");
    const registry = createVideoProviderRegistry([falAdapter]);
    const service = makeService(registry);

    await (service as any).processGeneration("generation-1");

    expect(submit).not.toHaveBeenCalled();
    expect(mockPrisma.generation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: GenerationStatus.FAILED,
          failureReason: "PROVIDER_NOT_REGISTERED",
        }),
      }),
    );
    expect(mockCredits.refundCredits).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 50 }),
    );
  });

  it("fails and refunds an ambiguous submission through generation recovery", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue(queuedGeneration());
    const registry = createVideoProviderRegistry([
      new MockVideoAdapter({
        providerKey: "FAL",
        ambiguousSubmit: true,
        ambiguousErrorCode: "PROVIDER_TIMEOUT",
      }),
    ]);
    const service = makeService(registry);

    await (service as any).processGeneration("generation-1");

    expect(mockPrisma.generation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: GenerationStatus.FAILED,
          failureReason: "PROVIDER_TIMEOUT",
        }),
      }),
    );
    expect(mockCredits.refundCredits).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 50 }),
    );
    expect(mockAuditLogs.log).toHaveBeenCalledWith(
      "user-1",
      "generation.fail",
      "Generation",
      "generation-1",
      undefined,
      { code: "PROVIDER_TIMEOUT" },
    );
  });

  it("includes sanitized submit diagnostics in the final failure log", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    mockPrisma.generation.findUnique.mockResolvedValue(queuedGeneration());
    const failingAdapter = {
      key: "FAL",
      submit: vi.fn().mockRejectedValue(
        new VideoProviderError(
          "PROVIDER_JOB_FAILED",
          undefined,
          "FAL",
          {
            code: 422,
            message: "invalid input [redacted-data] [redacted-url]",
            fields: ["code", "msg", "data"],
          },
        ),
      ),
      poll: vi.fn(),
      getResult: vi.fn(),
    } as any;
    const service = makeService(createVideoProviderRegistry([failingAdapter]));

    await (service as any).processGeneration("generation-1");

    const logs = warn.mock.calls.flat().join(" ");
    expect(logs).toContain("Generation generation-1 failed: PROVIDER_JOB_FAILED detail=");
    expect(logs).toContain("code=422");
    expect(logs).toContain("fields=code,msg,data");
    expect(logs).toContain("[redacted-data]");
    expect(logs).not.toContain("data:image");
    expect(logs).not.toContain("https://");
    warn.mockRestore();
  });
});

describe("GenerationsService provider spend control", () => {
  const createInput = {
    userId: "user-1",
    templateId: "template-1",
    inputValues: { name: "x" },
  };

  async function runCompletedGeneration(
    adapter: MockVideoAdapter,
    generationOverrides: Record<string, unknown> = {},
  ) {
    vi.useFakeTimers();
    try {
      mockPrisma.generation.findUnique.mockResolvedValue({
        ...createdGeneration,
        ...generationOverrides,
      });
      mockStorage.presign.mockResolvedValue({
        key: "output/generation-1.mp4",
        uploadUrl: "http://r2/upload",
      });
      mockStorage.complete.mockResolvedValue({ assetId: "asset-1" });
      const service = makeService(createVideoProviderRegistry([adapter]));
      const processing = (service as any).processGeneration("generation-1");

      await vi.advanceTimersByTimeAsync(3_000);
      await processing;
    } finally {
      vi.useRealTimers();
    }
  }

  it("rejects a disabled provider before credits are held", async () => {
    mockProviderConfigs.assertAvailable.mockRejectedValue(
      new VideoProviderError("PROVIDER_DISABLED", PROVIDER_UNAVAILABLE_MESSAGE),
    );
    const service = makeService();

    await expect(service.createGeneration(createInput)).rejects.toMatchObject({
      message: PROVIDER_UNAVAILABLE_MESSAGE,
      status: 503,
    });
    expect(mockReservations.reserve).not.toHaveBeenCalled();
    expect(mockCredits.reserveCredits).not.toHaveBeenCalled();
    expect(mockPrisma.generation.create).not.toHaveBeenCalled();
  });

  it("rejects a capped provider before credits are held", async () => {
    mockReservations.reserve.mockResolvedValue(false);
    const service = makeService();

    await expect(service.createGeneration(createInput)).rejects.toMatchObject({
      message: PROVIDER_UNAVAILABLE_MESSAGE,
      status: 503,
    });
    expect(PROVIDER_UNAVAILABLE_MESSAGE).not.toMatch(/FAL|KIE/i);
    expect(mockCredits.reserveCredits).not.toHaveBeenCalled();
    expect(mockPrisma.generation.create).not.toHaveBeenCalled();
  });

  it("releases a spend reservation when generation fails before provider charge", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue({
      ...createdGeneration,
      creditsReserved: 0,
      providerRequestId: null,
    });
    const service = makeService();

    await (service as any).failGeneration("generation-1", "GENERATION_FAILED");

    expect(mockReservations.release).toHaveBeenCalledWith("generation-1");
  });

  it("keeps a spend reservation when the provider request id is ambiguous", async () => {
    mockPrisma.generation.findUnique.mockResolvedValue({
      ...createdGeneration,
      creditsReserved: 0,
      providerRequestId: "provider-request-1",
    });
    const service = makeService();

    await (service as any).failGeneration("generation-1", "PROVIDER_TIMEOUT");

    expect(mockReservations.release).not.toHaveBeenCalled();
  });

  it("settles the reservation with the provider-reported cost", async () => {
    const adapter = new MockVideoAdapter({
      providerKey: "FAL",
      costMicros: 1_234,
    });

    await runCompletedGeneration(adapter);

    expect(mockReservations.settle).toHaveBeenCalledWith(
      "generation-1",
      1_234,
    );
  });

  it("settles the reservation with the estimated cost when none is reported", async () => {
    const adapter = new MockVideoAdapter({ providerKey: "FAL" });

    await runCompletedGeneration(adapter, { providerCostMicros: 7_777 });

    expect(mockReservations.settle).toHaveBeenCalledWith(
      "generation-1",
      7_777,
    );
  });
});
