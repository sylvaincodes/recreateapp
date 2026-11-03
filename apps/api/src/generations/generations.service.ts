import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { CreditsService } from "../credits/credits.service.js";
import { StorageService } from "../storage/storage.service.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { ModelsService } from "../models/models.service.js";
import {
  compilePrompt,
  validateTemplateBindings,
  type ModelCapabilities,
  calculateCreditCost,
  selectModelPrice,
} from "@repo/shared";
import { GenerationStatus, Prisma } from "@prisma/client";
import { fal } from "@fal-ai/client";

const FAL_POLL_INTERVAL_MS = 3000;
const FAL_MAX_POLL_ATTEMPTS = 120; // ~6 minutes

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
  ) {
    void this.recoverStuckGenerations();
  }

  async createGeneration({
    userId,
    templateId,
    inputValues,
    idempotencyKey,
  }: {
    userId: string;
    templateId: string;
    inputValues: Record<string, any>;
    idempotencyKey?: string;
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
          include: { inputs: true },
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

    // Calculate credit cost
    const latestPrice = selectModelPrice({
      prices: (model.prices as any[]) ?? [],
      now: new Date(),
      resolution: version.resolution,
      audio: false,
    });

    const pricePerMicros = latestPrice?.pricePerMicros ?? 0;
    const creditCost = calculateCreditCost({
      pricePerMicros,
      durationSeconds: version.durationSec,
      creditCostOverride: version.creditCostOverride ?? 0,
    });

    // Reserve credits atomically
    await this.credits.reserveCredits({
      userId,
      amount: creditCost,
      reason: `Generation reservation for template ${template.slug}`,
      referenceType: "Generation",
    });

    // Create generation record
    const generation = await this.prisma.generation.create({
      data: {
        userId,
        templateId,
        templateVersionId: version.id,
        modelId: version.modelId,
        status: GenerationStatus.QUEUED,
        providerKey: model.providerKey,
        creditsReserved: creditCost,
        creditsSpent: 0,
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
      { templateId, versionId: version.id, creditCost },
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
            creditCost: true,
            creditTier: true,
            creditCostOverride: true,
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

    return generation;
  }

  async getUserGenerations(
    userId: string,
    { status, limit = 20, cursor }: { status?: string; limit?: number; cursor?: string },
  ) {
    const where: Prisma.GenerationWhereInput = { userId };
    if (status) {
      where.status = status as GenerationStatus;
    }

    return this.prisma.generation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        outputAsset: true,
        template: { select: { id: true, slug: true, status: true } },
        templateVersion: {
          select: {
            name: true,
            modelId: true,
            durationSec: true,
            creditCost: true,
          },
        },
      },
    });
  }

  async getAllGenerations({
    status,
    limit = 50,
    cursor,
  }: { status?: string; limit?: number; cursor?: string }) {
    const where: Prisma.GenerationWhereInput = {};
    if (status) {
      where.status = status as GenerationStatus;
    }

    return this.prisma.generation.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        outputAsset: true,
        user: { select: { id: true, email: true } },
        template: { select: { id: true, slug: true } },
        templateVersion: {
          select: { name: true, modelId: true, durationSec: true },
        },
      },
    });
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
          template: { include: { publishedVersion: { include: { inputs: true } } } },
          templateVersion: { include: { inputs: true } },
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

      const version = generation.template?.publishedVersion ?? generation.templateVersion;
      if (!version) {
        await this.failGeneration(generationId, "No published template version found");
        return;
      }

      // Mark as processing
      await this.prisma.generation.update({
        where: { id: generationId },
        data: { status: GenerationStatus.PROCESSING },
      });

      // Compile prompt
      const inputs = (version.inputs ?? []).map((input: any) => ({
        key: input.key,
        type: input.type,
        mapsTo: input.mapsTo,
        slot: input.slot,
      }));

      const capabilities = generation.model?.capabilities as ModelCapabilities;
      const compiled = compilePrompt({
        template: version.promptTemplate,
        values: generation.inputValuesJson ?? {},
        inputs,
        capabilities: {
          maxReferenceImages: capabilities.maxReferenceImages,
          referenceSyntax: capabilities.referenceSyntax,
        },
      });

      if (compiled.issues.some((i) => i.code === "missing_value")) {
        await this.failGeneration(generationId, `Missing input values: ${compiled.issues.map((i) => i.message).join(", ")}`);
        return;
      }

      // Build FAL input
      const falInput: Record<string, any> = {};

      // Prompt field
      if (capabilities.promptField) {
        falInput[capabilities.promptField] = compiled.prompt;
      }

      // Negative prompt
      if (capabilities.negativePromptField && version.negativePrompt) {
        falInput[capabilities.negativePromptField] = version.negativePrompt;
      }

      // Aspect ratio
      if (capabilities.aspectRatioField && version.aspectRatio) {
        falInput[capabilities.aspectRatioField] = version.aspectRatio;
      }

      // Duration
      if (capabilities.durationField) {
        const duration =
          capabilities.durationValueType === "string"
            ? `${version.durationSec}`
            : version.durationSec;
        falInput[capabilities.durationField] = duration;
      }

      // Resolution
      if (capabilities.resolutionField && version.resolution) {
        falInput[capabilities.resolutionField] = version.resolution;
      }

      // Reference images
      const referenceInputs = inputs.filter(
        (input) =>
          input.mapsTo === TemplateMapsTo.REFERENCE_IMAGE ||
          input.type === "IMAGE",
      );

      if (referenceInputs.length > 0 && capabilities.referenceImagesField) {
        const imageUrls: string[] = [];
        for (const input of referenceInputs) {
          const value = generation.inputValuesJson?.[input.key];
          if (value) {
            imageUrls.push(Array.isArray(value) ? value : [value]);
          }
        }
        const flattened = imageUrls.flat();

        if (capabilities.referenceImagesIsArray) {
          falInput[capabilities.referenceImagesField] = flattened;
        } else {
          falInput[capabilities.referenceImagesField] = flattened[0] ?? null;
        }
      }

      // Source video
      if (capabilities.sourceVideoField) {
        const sourceInput = inputs.find(
          (input) => input.mapsTo === TemplateMapsTo.START_FRAME || input.mapsTo === TemplateMapsTo.END_FRAME,
        );
        if (sourceInput) {
          const value = generation.inputValuesJson?.[sourceInput.key];
          if (value) {
            const videos = Array.isArray(value) ? value : [value];
            if (capabilities.sourceVideoIsArray) {
              falInput[capabilities.sourceVideoField] = videos;
            } else {
              falInput[capabilities.sourceVideoField] = videos[0] ?? null;
            }
          }
        }
      }

      // Extra params
      if (capabilities.extraParams) {
        Object.assign(falInput, capabilities.extraParams);
      }

      // Submit to FAL
      fal.config({ credentials: process.env.FAL_KEY });

      let requestId: string;
      try {
        const submission = await fal.submit(generation.model.modelId, falInput);
        requestId = (submission as any).request_id ?? (submission as any).id ?? (submission as any).requestId;
        if (!requestId) {
          throw new Error("FAL submission did not return a request ID");
        }
      } catch (error) {
        await this.failGeneration(
          generationId,
          `FAL submission failed: ${(error as Error).message}`,
        );
        return;
      }

      // Store provider request ID
      await this.prisma.generation.update({
        where: { id: generationId },
        data: { providerRequestId: requestId },
      });

      // Poll for result
      let result: any = null;
      for (let attempt = 0; attempt < FAL_MAX_POLL_ATTEMPTS; attempt++) {
        await new Promise((resolve) =>
          setTimeout(resolve, FAL_POLL_INTERVAL_MS),
        );

        try {
          const status = await fal.status(requestId);
          const statusData = status as any;

          if (statusData.status === "COMPLETED" || statusData.status === "completed") {
            result = statusData.output ?? statusData.result ?? statusData;
            break;
          }

          if (statusData.status === "FAILED" || statusData.status === "failed") {
            await this.failGeneration(
              generationId,
              `FAL job failed: ${statusData.error ?? "Unknown error"}`,
            );
            return;
        }

          // Still processing, continue polling
        } catch (error) {
          this.logger.warn(
            `FAL status poll failed for ${requestId}: ${(error as Error).message}`,
          );
        }
      }

      if (!result) {
        await this.failGeneration(generationId, "FAL job timed out");
        return;
      }

      // Extract video URL from FAL result
      const videoUrl = this.extractVideoUrl(result);
      if (!videoUrl) {
        await this.failGeneration(generationId, "No video URL in FAL result");
        return;
      }

      // Upload to R2
      let outputAssetId: string | null = null;
      try {
        outputAssetId = await this.uploadVideoToR2(
          generation.userId,
          videoUrl,
          generation.id,
        );
      } catch (error) {
        await this.failGeneration(
          generationId,
          `R2 upload failed: ${(error as Error).message}`,
        );
        return;
      }

      // Mark as completed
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

      // Audit log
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
        `Processing error: ${(error as Error).message}`,
      );
    } finally {
      this.processing.delete(generationId);
    }
  }

  private async failGeneration(generationId: string, reason: string) {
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
        failureReason: reason,
        completedAt: new Date(),
      },
    });

    // Refund reserved credits on failure
    if (generation.creditsReserved > 0) {
      await this.credits.refundCredits({
        userId: generation.userId,
        amount: generation.creditsReserved,
        reason: `Generation failed: ${reason}`,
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
      { reason },
    );

    this.logger.warn(`Generation ${generationId} failed: ${reason}`);
  }

  private extractVideoUrl(result: any): string | null {
    if (!result || typeof result !== "object") return null;

    // Common FAL result shapes
    if (typeof result.video_url === "string") return result.video_url;
    if (typeof result.video === "string") return result.video;
    if (typeof result.url === "string") return result.url;
    if (Array.isArray(result.video)) return result.video[0] ?? null;
    if (result.video && typeof result.video.url === "string") return result.video.url;

    return null;
  }

  private async uploadVideoToR2(
    userId: string,
    videoUrl: string,
    generationId: string,
  ): Promise<string> {
    // Download video from FAL URL
    const response = await fetch(videoUrl);
    if (!response.ok) {
      throw new Error(`Failed to download video from FAL: ${response.status}`);
    }

    const contentType = response.headers.get("content-type") ?? "video/mp4";
    const buffer = await response.arrayBuffer();

    // Presign upload to get a PUT URL
    const presigned = await this.storage.presign(
      {
        fileName: `generation-${generationId}.mp4`,
        contentType: contentType as any,
        kind: "output",
        size: buffer.byteLength,
      },
      userId,
    );

    // Upload the video bytes to the presigned PUT URL
    const putResponse = await fetch(presigned.uploadUrl, {
      method: "PUT",
      body: Buffer.from(buffer),
      headers: { "Content-Type": contentType },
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
          // Refund and mark as failed since we don't know if FAL is still processing
          await this.failGeneration(gen.id, "Worker restarted during processing");
        } else {
          void this.processGeneration(gen.id).catch(() => {});
        }
      }
    } catch (error) {
      this.logger.error(`Stuck generation recovery failed: ${(error as Error).message}`);
    }
  }
}
