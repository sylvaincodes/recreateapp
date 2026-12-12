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
  resolveInputValues,
  resolvePricingSnapshot,
  resolveReferenceImageLimits,
  resolveReferenceVideoLimits,
  resolveTemplatePricingContext,
  validateReferenceImageMetadata,
  validateReferenceVideoMetadata,
  validateTemplateBindings,
  type ModelCapabilities,
  type PricingSnapshot,
  type ReferenceImageIssue,
} from "@repo/shared";
import {
  applyWatermark,
  formatProviderDiagnostic,
  isVideoProviderError,
  sanitizeLogText,
  secretsFromUrl,
  toArrayBufferBody,
  type GenerationFailureCode,
  type ProviderDiagnostic,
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
    authUserId,
    templateId,
    inputValues,
    idempotencyKey,
    role,
  }: {
    userId: string;
    authUserId?: string;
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
    const pricingContext = resolveTemplatePricingContext({
      capabilities,
      previewAssetId: version.previewAssetId,
      referenceVideoDurationSec: (version as any).referenceVideoDurationSec,
      modelParams: (version as any).modelParams,
    });

    // Reject invalid reference-video durations before reserving credits.
    if (pricingContext.hasReferenceVideo) {
      const issue = validateReferenceVideoMetadata(
        resolveReferenceVideoLimits(capabilities),
        { durationSec: pricingContext.referenceVideoSeconds },
      )[0];
      if (issue) throw new BadRequestException(issue.message);
    }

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

    // Resolve configured defaults for missing values and reject required
    // inputs that would otherwise fail later during prompt compilation. This
    // runs before any credits are reserved.
    const { values: resolvedInputValues, missingRequired } = resolveInputValues(
      version.inputs as Array<{
        key: string;
        type?: string | null;
        mapsTo?: string | null;
        required?: boolean | null;
        config?: unknown;
      }>,
      inputValues,
    );

    if (missingRequired.length > 0) {
      const missingLabels = missingRequired.map((key) => {
        const match = version.inputs.find((input) => input.key === key);
        return match?.label ?? key;
      });
      throw new BadRequestException({
        message: `Missing required input${missingLabels.length > 1 ? "s" : ""}: ${missingLabels.join(", ")}`,
        missingInputs: missingRequired,
      });
    }

    // Reference media must be backed by an asset in our own storage and meet
    // the model's limits. This runs before any credits are reserved.
    await this.assertReferenceMedia(
      version.inputs as Array<{
        key: string;
        type?: string | null;
        mapsTo?: string | null;
        required?: boolean | null;
      }>,
      resolvedInputValues,
      capabilities,
      userId,
      authUserId,
    );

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
      hasReferenceVideo: pricingContext.hasReferenceVideo,
      referenceVideoSeconds: pricingContext.referenceVideoSeconds,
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
        inputValuesJson: resolvedInputValues as Prisma.InputJsonObject,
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
        await this.failGeneration(
          generationId,
          this.failureCodeFor(error),
          this.failureDetailFor(error),
        );
        return;
      }

      // Use the version the user was charged for, not whatever is published now
      const version =
        generation.templateVersion ?? generation.template?.publishedVersion;
      if (!version) {
        await this.failGeneration(
          generationId,
          "GENERATION_FAILED",
          "template version unavailable",
        );
        return;
      }

      const model = generation.model;
      const capabilities = model?.capabilities as ModelCapabilities | null | undefined;
      if (!model || !capabilities) {
        await this.failGeneration(
          generationId,
          "GENERATION_FAILED",
          "model or capabilities unavailable",
        );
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
        config: input.config,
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
        await this.failGeneration(
          generationId,
          "GENERATION_FAILED",
          "missing required input value",
        );
        return;
      }

      let referenceVideoUrls: string[] = [];
      if (capabilities.sourceVideoField) {
        const referenceUrl = await this.resolveReferenceVideoUrl(
          version as VideoTemplateVersion,
        );
        if (referenceUrl) referenceVideoUrls.push(referenceUrl);
      }

      this.devLog(
        `Provider submit generation=${generationId} endpoint=${endpointId} inputKeys=${Object.keys(values).join(",")}`,
      );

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
        const diagnostic = isVideoProviderError(error)
          ? error.diagnostic
          : undefined;
        const detail = this.failureDetailFor(error, diagnostic);
        this.logger.warn(
          `Submit failed generation=${generationId} code=${this.failureCodeFor(error)} detail=${detail ?? "none"}`,
        );
        this.logProviderDiagnostic(generationId, diagnostic);
        await this.failGeneration(generationId, this.failureCodeFor(error), detail);
        return;
      }

      this.devLog(
        `Provider submit result generation=${generationId} hasRequestId=${Boolean(submitResult.requestId)} errorCode=${submitResult.errorCode ?? "none"}`,
      );

      if (submitResult.ambiguous || !submitResult.requestId) {
        const code = submitResult.errorCode ?? "PROVIDER_JOB_FAILED";
        const detail =
          formatProviderDiagnostic(submitResult.diagnostic) ??
          "submit returned no requestId";
        this.logger.warn(
          `Submit failed generation=${generationId} code=${code} detail=${detail}`,
        );
        await this.failGeneration(generationId, code, detail);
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
          this.logProviderDiagnostic(
            generationId,
            isVideoProviderError(error) ? error.diagnostic : undefined,
          );
          this.logger.warn(
            `Provider status poll failed with code ${this.failureCodeFor(error)}`,
          );
          continue;
        }

        if (pollResult.status === "FAILED") {
          const detail = formatProviderDiagnostic(pollResult.diagnostic);
          this.logProviderDiagnostic(generationId, pollResult.diagnostic);
          await this.failGeneration(generationId, "PROVIDER_JOB_FAILED", detail);
          return;
        }

        if (pollResult.status === "COMPLETED") {
          try {
            const result = await provider.getResult({ providerKey, endpointId, requestId });
            videoUrl = result.videoUrl;
            actualCostMicros = result.costMicros ?? null;
          } catch (error) {
            const detail = this.failureDetailFor(error);
            this.logProviderDiagnostic(
              generationId,
              isVideoProviderError(error) ? error.diagnostic : undefined,
            );
            await this.failGeneration(
              generationId,
              this.failureCodeFor(error),
              detail,
            );
            return;
          }
          break;
        }
      }

      if (!videoUrl) {
        await this.failGeneration(
          generationId,
          "PROVIDER_TIMEOUT",
          `no completed video URL after ${VIDEO_MAX_POLL_ATTEMPTS} polls`,
        );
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
      } catch (error) {
        const detail = this.safeErrorMessage(error);
        this.logger.warn(
          `Generation ${generationId} output upload failed: ${detail ?? "none"}`,
        );
        await this.failGeneration(generationId, "GENERATION_FAILED", detail);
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
      await this.failGeneration(
        generationId,
        this.failureCodeFor(error),
        this.failureDetailFor(error),
      );
    } finally {
      this.processing.delete(generationId);
    }
  }

  private failureCodeFor(error: unknown): GenerationFailureCode {
    return isVideoProviderError(error) ? error.code : "GENERATION_FAILED";
  }

  private async assertReferenceMedia(
    inputs: Array<{
      key: string;
      type?: string | null;
      mapsTo?: string | null;
      required?: boolean | null;
    }>,
    values: Record<string, unknown>,
    capabilities: ModelCapabilities,
    profileId: string,
    authUserId?: string,
  ): Promise<void> {
    const limits = resolveReferenceImageLimits(capabilities);
    const issues: ReferenceImageIssue[] = [];
    const ownerIds =
      authUserId && authUserId !== profileId
        ? [profileId, authUserId]
        : [profileId];
    let imageCount = 0;

    for (const input of inputs) {
      const type = String(input.type ?? "").toUpperCase();
      const mapsTo = String(input.mapsTo ?? "").toUpperCase();
      const isImage =
        type === "IMAGE" ||
        mapsTo === "REFERENCE_IMAGE" ||
        mapsTo === "START_FRAME" ||
        mapsTo === "END_FRAME";
      const isReferenceMedia =
        isImage || type === "VIDEO" || mapsTo === "REFERENCE_IMAGE";
      if (!isReferenceMedia) continue;

      const raw = values[input.key];
      const candidates = Array.isArray(raw) ? raw : [raw];
      const present = candidates.filter(
        (candidate) =>
          candidate !== undefined && candidate !== null && candidate !== "",
      );

      if (input.required && present.length === 0) {
        issues.push({
          path: input.key,
          message: "Upload an image before generating.",
          code: "missing_value",
        });
        continue;
      }

      if (isImage) imageCount += present.length;

      for (const candidate of present) {
        const storageKey =
          typeof candidate === "string"
            ? this.storage.storageKeyFromPublicUrl(candidate)
            : null;
        if (!storageKey) {
          issues.push({
            path: input.key,
            message: "Reference media must be uploaded to this site.",
            code: "invalid_source",
          });
          continue;
        }

        const asset = await this.prisma.asset.findFirst({
          where: { storageKey, owner: { in: ownerIds } },
          select: {
            mimeType: true,
            size: true,
            width: true,
            height: true,
            format: true,
            moderationStatus: true,
          },
        });
        if (!asset) {
          issues.push({
            path: input.key,
            message: "Reference media could not be found.",
            code: "asset_not_found",
          });
          continue;
        }
        if (asset.moderationStatus === "REJECTED") {
          issues.push({
            path: input.key,
            message: "Reference media is not available.",
            code: "asset_rejected",
          });
          continue;
        }

        if (isImage) {
          issues.push(
            ...validateReferenceImageMetadata(
              {
                width: asset.width,
                height: asset.height,
                format: asset.format,
                mimeType: asset.mimeType,
                size: asset.size,
              },
              limits,
              input.key,
            ),
          );
        }
      }
    }

    const maxImages = capabilities.maxReferenceImages;
    if (
      typeof maxImages === "number" &&
      Number.isFinite(maxImages) &&
      imageCount > maxImages
    ) {
      issues.push({
        path: "reference_images",
        message: `This template accepts at most ${maxImages} reference image(s).`,
        code: "too_many_images",
      });
    }

    if (issues.length > 0) {
      throw new BadRequestException({
        message: "Invalid reference media",
        issues,
      });
    }
  }

  private get isDev(): boolean {
    return process.env.NODE_ENV !== "production";
  }

  private devLog(message: string): void {
    if (!this.isDev) return;
    this.logger.debug(`[DEV] ${message}`);
  }

  private safeErrorMessage(error: unknown): string | undefined {
    const raw = error instanceof Error ? error.message : String(error);
    return sanitizeLogText(raw);
  }

  private failureDetailFor(
    error: unknown,
    diagnostic?: ProviderDiagnostic,
  ): string | undefined {
    const resolvedDiagnostic =
      diagnostic ??
      (isVideoProviderError(error) ? error.diagnostic : undefined);
    const parts = [
      this.safeErrorMessage(error),
      formatProviderDiagnostic(resolvedDiagnostic),
    ];
    return parts.filter(Boolean).join(" ") || undefined;
  }

  private logProviderDiagnostic(
    generationId: string,
    diagnostic?: ProviderDiagnostic,
  ): void {
    const detail = formatProviderDiagnostic(diagnostic);
    if (!detail) return;
    this.logger.warn(`Provider diagnostic generation=${generationId} ${detail}`);
  }

  private async failGeneration(
    generationId: string,
    code: GenerationFailureCode,
    detail?: string,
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

    this.logger.warn(
      `Generation ${generationId} failed: ${code}${detail ? ` detail=${detail}` : ""}`,
    );
  }

  private async uploadVideoToR2(
    userId: string,
    videoUrl: string,
    generationId: string,
    watermarked: boolean,
  ): Promise<string> {
    // Download video from the provider URL
    const response = await fetch(videoUrl);
    if (!response.ok) {
      if (this.isDev) {
        const body = await response.text().catch(() => "");
        this.logger.warn(
          `[DEV] Output video download failed generation=${generationId} status=${response.status} body=${sanitizeLogText(body) ?? "[empty]"}`,
        );
      }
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

    const loggedContentType =
      sanitizeLogText(uploadContentType) ?? "unknown";

    this.devLog(
      `R2 presign generation=${generationId} bytes=${uploadBytes.byteLength} contentType=${loggedContentType}`,
    );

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

    this.devLog(
      `R2 PUT generation=${generationId} bytes=${uploadBytes.byteLength} contentType=${loggedContentType}`,
    );

    // Upload the video bytes to the presigned PUT URL. Never log this URL.
    const putResponse = await fetch(presigned.uploadUrl, {
      method: "PUT",
      body: toArrayBufferBody(uploadBytes),
      headers: { "Content-Type": uploadContentType },
    });

    if (!putResponse.ok) {
      if (this.isDev) {
        const body = await putResponse.text().catch(() => "");
        const responseType =
          sanitizeLogText(putResponse.headers.get("content-type") ?? "") ??
          "unknown";
        this.logger.warn(
          `[DEV] R2 PUT failed generation=${generationId} status=${putResponse.status} contentType=${responseType} bytes=${uploadBytes.byteLength} body=${sanitizeLogText(body, secretsFromUrl(presigned.uploadUrl)) ?? "[empty]"}`,
        );
      }
      throw new Error(`Failed to upload video to R2: ${putResponse.status}`);
    }

    this.devLog(`R2 PUT ok generation=${generationId} status=${putResponse.status}`);

    // Complete the upload to create the Asset record
    const completed = await this.storage.complete(
      { key: presigned.key },
      userId,
    );

    this.devLog(
      `R2 complete generation=${generationId} hasAssetId=${Boolean(completed.assetId)}`,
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
          await this.failGeneration(
            gen.id,
            "GENERATION_FAILED",
            "recovered from stuck PROCESSING state",
          );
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
