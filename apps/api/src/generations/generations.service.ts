import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { GenerationStatus, Prisma, TemplateMapsTo } from "@prisma/client";
import {
  compilePrompt,
  resolvePricingSnapshot,
  validateTemplateBindings,
  type ModelCapabilities,
  type PricingSnapshot,
} from "@repo/shared";
import {
  applyWatermark,
  isVideoProviderError,
  type GenerationFailureCode,
  type ProviderKey,
  type VideoProviderRegistry,
  type VideoTemplateVersion,
} from "@repo/shared/video";
import {
  PROVIDER_UNAVAILABLE_MESSAGE,
} from "@repo/shared";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { VIDEO_PROVIDER_REGISTRY } from "../video-providers/video-providers.module.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { CreditsService } from "../credits/credits.service.js";
import { MarkupOverridesService } from "../markup-overrides/markup-overrides.service.js";
import { ModelsService } from "../models/models.service.js";
import { PricingSettingsService } from "../pricing-settings/pricing-settings.service.js";
import { ProviderConfigService } from "../provider-settings/provider-config.service.js";
import { ProviderSpendReservationsService } from "../provider-settings/provider-spend-reservations.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { StorageService } from "../storage/storage.service.js";
import { SubscriptionsService } from "../subscriptions/subscriptions.service.js";
import { toCursorPage } from "../common/pagination.js";

const VIDEO_POLL_INTERVAL_MS = 3000;
const VIDEO_MAX_POLL_ATTEMPTS = 200; // ~6 minutes

@Injectable()
export class GenerationsService {
  private readonly logger = new Logger(GenerationsService.name);
  private readonly processing = new Set<string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
    private readonly storage: StorageService,
    private readonly auditLogs: AuditLogsService,
    private readonly models: ModelsService,
    private readonly pricingSettings: PricingSettingsService,
    private readonly markupOverrides: MarkupOverridesService,
    private readonly subscriptions: SubscriptionsService,
    @Inject(VIDEO_PROVIDER_REGISTRY)
    private readonly providers: VideoProviderRegistry,
    private readonly providerConfigs: ProviderConfigService,
    private readonly reservations: ProviderSpendReservationsService,
  ) {
    void this.recoverStuckGenerations();
  }

  async createGeneration({
    userId,
    templateId,
    inputValues,
    idempotencyKey,
    role,
  }: {
    userId: string;
    templateId: string;
    inputValues: Record<string, any>;
    idempotencyKey?: string;
    role?: string;
  }) {
    // Idempotency: return existing generation if key was already used
    if (idempotencyKey) {
      const existing = await this.prisma.generation.findUnique({
        where: { idempotencyKey },
        include: { outputAsset: true },
      });
      if (existing) {
        return existing;
      }
    }

    // Fetch the template and its published version
    const template = await this.prisma.template.findUnique({
      where: { id: templateId },
      include: {
        publishedVersion: {
          include: {
            inputs: true,
            model: { include: { prices: true } },
          },
        },
      },
    });

    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }

    if (template.status !== "PUBLISHED") {
      throw new BadRequestException(
        `Template ${templateId} is not published`,
      );
    }

    const version = template.publishedVersion;
    if (!version) {
      throw new BadRequestException(
        `Template ${templateId} has no published version`,
      );
    }

    // Fetch model and capabilities
    const model = await this.models.getById(version.modelId);
    if (!model.isActive) {
      throw new BadRequestException(
        `Model ${model.displayName} is not active`,
      );
    }

    const capabilities = model.capabilities as ModelCapabilities;

    // Validate bindings
    const { issues } = validateTemplateBindings(
      version.promptTemplate,
      version.inputs as any[],
      capabilities,
    );
    if (issues.length > 0) {
      throw new BadRequestException({
        message: "Template binding validation failed",
        issues,
      });
    }

    // Fetch platform pricing settings and model-specific markup override
    const [platformSettings, modelMarkupOverride] = await Promise.all([
      this.pricingSettings.getCurrent(),
      this.markupOverrides.getForModel(version.modelId),
    ]);

    // Resolve the complete pricing snapshot
    const pricingSnapshot = resolvePricingSnapshot({
      modelId: version.modelId,
      accessLevel: version.accessLevel,
      prices: Array.isArray((version.model as any)?.prices)
        ? (version.model as any).prices
        : [],
      platformSettings,
      modelMarkupOverride,
      now: new Date(),
      resolution: version.resolution ?? undefined,
      audio: undefined,
      durationSeconds: version.durationSec,
      creditCostOverride: version.creditCostOverride,
    });

    if (pricingSnapshot.providerCostMicros === 0 && pricingSnapshot.creditsCharged === 0 && version.accessLevel !== "FREE") {
      throw new BadRequestException(
        `Pricing is not configured for model "${model.displayName}". Add a model price before generating, or contact an administrator.`,
      );
    }

    const providerCostMicros = pricingSnapshot.providerCostMicros;
    const customerPriceMicros = pricingSnapshot.customerPriceMicros;
    const creditsCharged = pricingSnapshot.creditsCharged;
    const watermarked =
      role !== "ADMIN" &&
      !(await this.subscriptions.hasPaidSubscriptionInGoodStanding(userId));

    const generationId = randomUUID();
    try {
      await this.providerConfigs.assertAvailable(model.providerKey);
    } catch (error) {
      if (isVideoProviderError(error)) {
        throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE_MESSAGE);
      }
      throw error;
    }

    const spendReserved = await this.reservations.reserve(
      generationId,
      model.providerKey,
      providerCostMicros,
    );
    if (!spendReserved) {
      throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE_MESSAGE);
    }

    // Reserve credits atomically (skip for zero-cost generations)
    if (creditsCharged > 0) {
      try {
        await this.credits.reserveCredits({
          userId,
          amount: creditsCharged,
          reason: `Generation reservation for template ${template.slug}`,
          referenceType: "Generation",
        });
      } catch (error) {
        await this.reservations.release(generationId);
        throw error;
      }
    }

    // Create generation record with full pricing snapshot
    const generation = await this.prisma.generation.create({
      data: {
        id: generationId,
        userId,
        templateId,
        templateVersionId: version.id,
        modelId: version.modelId,
        status: GenerationStatus.QUEUED,
        watermarked,
        providerKey: model.providerKey,
        creditsReserved: creditsCharged,
        creditsSpent: 0,
        providerCostMicros,
        customerPriceMicros,
        creditsPerUsd: pricingSnapshot.creditsPerUsd,
        markupPercent: pricingSnapshot.markupPercent,
        pricingSnapshot: {
          ...pricingSnapshot,
          templateId,
          templateVersionId: version.id,
          userId,
          generatedAt: new Date().toISOString(),
        },
        inputValuesJson: inputValues,
        idempotencyKey,
      },
      include: { outputAsset: true },
    });

    // Audit log
    await this.auditLogs.log(
      userId,
      "generation.create",
      "Generation",
      generation.id,
      undefined,
      { templateId, versionId: version.id, creditsCharged },
    );

    // Trigger async processing (fire-and-forget)
    void this.processGeneration(generation.id).catch((error) => {
      this.logger.error(
        `Generation ${generation.id} processing failed: ${error.message}`,
      );
    });

    return generation;
  }

  async getGeneration(id: string, userId?: string) {
    const generation = await this.prisma.generation.findUnique({
      where: { id },
      include: {
        outputAsset: true,
        template: { select: { id: true, slug: true, status: true } },
        templateVersion: {
          select: {
            id: true,
            name: true,
            modelId: true,
            durationSec: true,
            creditTier: true,
            creditCostOverride: true
          },
        },
      },
    });

    if (!generation) {
      throw new NotFoundException(`Generation ${id} not found`);
    }

    if (userId && generation.userId !== userId) {
      throw new ForbiddenException("Not authorized to view this generation");
    }

    return this.toGenerationResponse(generation);
  }

  async getUserGenerations(
    userId: string,
    {
      statuses,
      limit = 20,
      cursor,
    }: { statuses?: GenerationStatus[]; limit?: number; cursor?: string },
  ) {
    const where: Prisma.GenerationWhereInput = { userId };
    if (statuses && statuses.length > 0) {
      where.status = { in: statuses };
    }

    const rows = await this.prisma.generation.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        outputAsset: true,
        template: { select: { id: true, slug: true, status: true } },
        templateVersion: {
          select: {
            name: true,
            modelId: true,
            durationSec: true,
          },
        },
      },
    });

    const page = toCursorPage(rows, limit);
    return {
      items: page.items.map((generation) => this.toGenerationResponse(generation)),
      nextCursor: page.nextCursor,
    };
  }

  async getUserGenerationsSummary(userId: string) {
    const [total, completed, failed, active, credits] = await Promise.all([
      this.prisma.generation.count({ where: { userId } }),
      this.prisma.generation.count({
        where: { userId, status: "COMPLETED" },
      }),
      this.prisma.generation.count({
        where: { userId, status: { in: ["FAILED", "CANCELLED"] } },
      }),
      this.prisma.generation.count({
        where: {
          userId,
          status: {
            in: [
              "QUEUED",
              "SUBMITTING",
              "AMBIGUOUS_SUBMISSION",
              "PROCESSING",
              "FINALIZING",
            ],
          },
        },
      }),
      this.prisma.generation.aggregate({
        where: { userId },
        _sum: { creditsSpent: true },
      }),
    ]);

    return {
      total,
      completed,
      active,
      failed,
      creditsUsed: credits._sum.creditsSpent ?? 0,
    };
  }

  async getAllGenerations({
    statuses,
    limit = 20,
    cursor,
  }: { statuses?: GenerationStatus[]; limit?: number; cursor?: string }) {
    const where: Prisma.GenerationWhereInput = {};
    if (statuses && statuses.length > 0) {
      where.status = { in: statuses };
    }

    const rows = await this.prisma.generation.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        outputAsset: true,
        user: { select: { id: true, email: true, role: true } },
        template: { select: { id: true, slug: true } },
        templateVersion: {
          select: { name: true, modelId: true, durationSec: true },
        },
      },
    });

    const page = toCursorPage(rows, limit);
    return {
      items: page.items.map((generation) => this.toGenerationResponse(generation)),
      nextCursor: page.nextCursor,
    };
  }

  private toGenerationResponse(generation: any) {
    let outputUrl: string | null = null;

    if (generation.outputAsset?.storageKey) {
      try {
        outputUrl = this.storage.publicUrlForKey(generation.outputAsset.storageKey);
      } catch {
        outputUrl = null;
      }
    }

    return {
      ...generation,
      inputValuesJson: this.stripInternalInputValues(generation.inputValuesJson),
      outputUrl,
      templateVersion: generation.templateVersion
        ? {
            ...generation.templateVersion,
            durationSeconds: generation.templateVersion.durationSec,
          }
        : null,
    };
  }

  private stripInternalInputValues(value: unknown) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return value;
    }

    const sanitized = { ...(value as Record<string, unknown>) };
    delete sanitized._outputUrl;
    return sanitized;
  }



  private async processGeneration(generationId: string) {
    if (this.processing.has(generationId)) {
      return;
    }
    this.processing.add(generationId);

    try {
      const generation = await this.prisma.generation.findUnique({
        where: { id: generationId },
        include: {
          templateVersion: {
            include: { inputs: { orderBy: { sortOrder: "asc" } } },
          },
          template: {
            include: {
              publishedVersion: {
                include: { inputs: { orderBy: { sortOrder: "asc" } } },
              },
            },
          },
          model: true,
        },
      });

      if (!generation) {
        this.logger.warn(`Generation ${generationId} not found for processing`);
        return;
      }

      if (generation.status !== GenerationStatus.QUEUED) {
        return;
      }

      let provider;
      try {
        provider = this.providers.resolve(generation.providerKey);
      } catch (error) {
        await this.failGeneration(generationId, this.failureCodeFor(error));
        return;
      }

      // Use the version the user was charged for, not whatever is published now
      const version =
        generation.templateVersion ?? generation.template?.publishedVersion;
      if (!version) {
        await this.failGeneration(generationId, "GENERATION_FAILED");
        return;
      }

      const model = generation.model;
      const capabilities = model?.capabilities as ModelCapabilities | null | undefined;
      if (!model || !capabilities) {
        await this.failGeneration(generationId, "GENERATION_FAILED");
        return;
      }

      const providerKey = generation.providerKey as ProviderKey;
      const endpointId = model.modelId;

      await this.prisma.generation.update({
        where: { id: generationId },
        data: { status: GenerationStatus.PROCESSING },
      });

      const inputs = (version.inputs ?? []).map((input: any) => ({
        key: input.key,
        type: input.type,
        mapsTo: input.mapsTo,
        slot: input.slot,
      }));

      const rawValues = generation.inputValuesJson;
      const values: Record<string, unknown> =
        rawValues && typeof rawValues === "object" && !Array.isArray(rawValues)
          ? (rawValues as Record<string, unknown>)
          : {};

      const compiled = compilePrompt({
        template: version.promptTemplate,
        values,
        inputs,
        capabilities: {
          maxReferenceImages: capabilities.maxReferenceImages,
          referenceSyntax: capabilities.referenceSyntax,
        },
      });

      if (compiled.issues.some((i) => i.code === "missing_value")) {
        await this.failGeneration(generationId, "GENERATION_FAILED");
        return;
      }

      let referenceVideoUrls: string[] = [];
      if (capabilities.sourceVideoField) {
        const referenceUrl = await this.resolveReferenceVideoUrl(
          version as VideoTemplateVersion,
        );
        if (referenceUrl) referenceVideoUrls.push(referenceUrl);
      }

      let submitResult;
      try {
        submitResult = await provider.submit({
          providerKey,
          endpointId,
          capabilities,
          templateVersion: version as VideoTemplateVersion,
          inputValues: values,
          compiledPrompt: compiled.prompt,
          referenceVideoUrls,
        });
      } catch (error) {
        await this.failGeneration(generationId, this.failureCodeFor(error));
        return;
      }

      if (submitResult.ambiguous || !submitResult.requestId) {
        await this.failGeneration(
          generationId,
          submitResult.errorCode ?? "PROVIDER_JOB_FAILED",
        );
        return;
      }

      const requestId = submitResult.requestId;
      await this.prisma.generation.update({
        where: { id: generationId },
        data: { providerRequestId: requestId },
      });

      let videoUrl: string | null = null;
      let actualCostMicros: number | null = null;
      for (let attempt = 0; attempt < VIDEO_MAX_POLL_ATTEMPTS; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, VIDEO_POLL_INTERVAL_MS));

        let pollResult;
        try {
          pollResult = await provider.poll({ providerKey, endpointId, requestId });
        } catch (error) {
          this.logger.warn(
            `Provider status poll failed with code ${this.failureCodeFor(error)}`,
          );
          continue;
        }

        if (pollResult.status === "COMPLETED") {
          try {
            const result = await provider.getResult({ providerKey, endpointId, requestId });
            videoUrl = result.videoUrl;
            actualCostMicros = result.costMicros ?? null;
          } catch (error) {
            await this.failGeneration(generationId, this.failureCodeFor(error));
            return;
          }
          break;
        }
      }

      if (!videoUrl) {
        await this.failGeneration(generationId, "PROVIDER_TIMEOUT");
        return;
      }

      await this.reservations.settle(
        generationId,
        actualCostMicros ?? generation.providerCostMicros,
      );

      let outputAssetId: string | null = null;
      try {
        outputAssetId = await this.uploadVideoToR2(
          generation.userId,
          videoUrl,
          generation.id,
          generation.watermarked,
        );
      } catch {
        await this.failGeneration(generationId, "GENERATION_FAILED");
        return;
      }

      await this.prisma.generation.update({
        where: { id: generationId },
        data: {
          status: GenerationStatus.COMPLETED,
          outputAssetId,
          creditsSpent: generation.creditsReserved,
          completedAt: new Date(),
        },
        include: { outputAsset: true },
      });

      await this.auditLogs.log(
        generation.userId,
        "generation.complete",
        "Generation",
        generationId,
        undefined,
        { outputAssetId, creditsSpent: generation.creditsReserved },
      );

      this.logger.log(`Generation ${generationId} completed successfully`);
    } catch (error) {
      await this.failGeneration(generationId, this.failureCodeFor(error));
    } finally {
      this.processing.delete(generationId);
    }
  }

  private failureCodeFor(error: unknown): GenerationFailureCode {
    return isVideoProviderError(error) ? error.code : "GENERATION_FAILED";
  }

  private async failGeneration(
    generationId: string,
    code: GenerationFailureCode,
  ) {
    const generation = await this.prisma.generation.findUnique({
      where: { id: generationId },
    });

    if (!generation) return;

    if (generation.status === GenerationStatus.COMPLETED || generation.status === GenerationStatus.FAILED) {
      return;
    }

    await this.prisma.generation.update({
      where: { id: generationId },
      data: {
        status: GenerationStatus.FAILED,
        failureReason: code,
        completedAt: new Date(),
      },
    });

    // A generation with no provider request ID failed before the provider
    // could charge, so its spend reservation can be released.
    if (!generation.providerRequestId) {
      await this.reservations.release(generationId);
    }

    // Refund reserved credits on failure
    if (generation.creditsReserved > 0) {
      await this.credits.refundCredits({
        userId: generation.userId,
        amount: generation.creditsReserved,
        reason: `Generation failed: ${code}`,
        referenceType: "Generation",
        referenceId: generationId,
      });
    }

    await this.auditLogs.log(
      generation.userId,
      "generation.fail",
      "Generation",
      generationId,
      undefined,
      { code },
    );

    this.logger.warn(`Generation ${generationId} failed: ${code}`);
  }

  private async uploadVideoToR2(
    userId: string,
    videoUrl: string,
    generationId: string,
    watermarked: boolean,
  ): Promise<string> {
    // Download video from FAL URL
    const response = await fetch(videoUrl);
    if (!response.ok) {
      throw new Error(`Failed to download video from FAL: ${response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "video/mp4";
    const buffer = await response.arrayBuffer();
    let uploadBytes: Uint8Array = new Uint8Array(buffer);
    let uploadContentType = contentType;

    if (watermarked) {
      const watermarkPath =
        process.env.WATERMARK_PATH ?? join(process.cwd(), "assets", "watermark.png");
      const watermarkedVideo = await applyWatermark({
        input: uploadBytes,
        watermarkPath,
      });
      uploadBytes = watermarkedVideo.data;
      uploadContentType = "video/mp4";
    }

    // Presign upload to get a PUT URL
    const presigned = await this.storage.presign(
      {
        fileName: `generation-${generationId}.mp4`,
        contentType: uploadContentType as any,
        kind: "output",
        size: uploadBytes.byteLength,
      },
      userId,
    );

    // Upload the video bytes to the presigned PUT URL
    const putResponse = await fetch(presigned.uploadUrl, {
      method: "PUT",
      body: uploadBytes,
      headers: { "Content-Type": uploadContentType },
    });

    if (!putResponse.ok) {
      throw new Error(`Failed to upload video to R2: ${putResponse.status}`);
    }

    // Complete the upload to create the Asset record
    const completed = await this.storage.complete(
      { key: presigned.key },
      userId,
    );

    return completed.assetId;
  }

  private async recoverStuckGenerations() {
    try {
      const stuck = await this.prisma.generation.findMany({
        where: {
          status: {
            in: [GenerationStatus.QUEUED, GenerationStatus.PROCESSING],
          },
        },
      });

      for (const gen of stuck) {
        this.logger.log(`Recovering stuck generation ${gen.id} (status: ${gen.status})`);
        if (gen.status === GenerationStatus.PROCESSING) {
          // Refund and mark as failed since we don't know if the provider is still processing
          await this.failGeneration(gen.id, "GENERATION_FAILED");
        } else {
          void this.processGeneration(gen.id).catch(() => {});
        }
      }
    } catch (error) {
      this.logger.error(`Stuck generation recovery failed: ${(error as Error).message}`);
    }
  }

  // Replace the two field names with the real ones from TemplateVersion in schema.prisma
      private async resolveReferenceVideoUrl(version: {
    previewAssetId?: string | null;
  }): Promise<string | null> {
    if (!version.previewAssetId) return null;

    const asset = await this.prisma.asset.findUnique({
      where: { id: version.previewAssetId },
    });
    if (!asset) return null;

    try {
      return this.storage.publicUrlForKey(asset.storageKey);
    } catch {
      return null; // R2 public base URL not configured
    }
  }
}
