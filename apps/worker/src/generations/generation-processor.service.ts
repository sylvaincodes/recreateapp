import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { CreditsService } from "../credits/credits.service.js";
import { ProvidersService } from "../providers/providers.service.js";
import { OutboxEventService } from "../outbox/outbox-event.service.js";
import { OutputStorageService } from "../storage/output-storage.service.js";
import {
  GenerationStatus,
  Prisma,
  type ProviderKey,
} from "@prisma/client";
import { ProviderSpendService } from "../provider-settings/provider-spend.service.js";
import {
  formatProviderDiagnostic,
  isVideoProviderError,
  sanitizeLogText,
  type ProviderDiagnostic,
} from "@repo/shared/video";

const MAX_SUBMIT_ATTEMPTS = 5;
const MAX_POLL_ATTEMPTS = 120;
const MAX_FINALIZE_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 3000;

@Injectable()
export class GenerationProcessorService {

  private readonly logger = new Logger(GenerationProcessorService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly credits: CreditsService,
    private readonly providers: ProvidersService,
    private readonly outbox: OutboxEventService,
    private readonly outputStorage: OutputStorageService,
    private readonly providerSpend: ProviderSpendService,
  ) {}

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

  async processSubmit(generationId: string, previousDetail?: string) {
    const generation = await this.prisma.generation.findUnique({
      where: { id: generationId },
      include: {
        templateVersion: { include: { inputs: true, model: true } },
      },
    });

    if (!generation) {
      throw new NotFoundException(`Generation ${generationId} not found`);
    }

    if (
      generation.status !== GenerationStatus.QUEUED &&
      generation.status !== GenerationStatus.SUBMITTING
    ) {
      this.logger.warn(
        `Generation ${generationId} is not in SUBMITTING state: ${generation.status}`,
      );
      return;
    }

    if (generation.attemptSubmitting >= MAX_SUBMIT_ATTEMPTS) {
      await this.failGeneration(
        generationId,
        "PROVIDER_JOB_FAILED",
        previousDetail ?? `max submit attempts (${MAX_SUBMIT_ATTEMPTS}) exhausted`,
      );
      return;
    }

    await this.prisma.generation.update({
      where: { id: generationId },
      data: {
        status: GenerationStatus.SUBMITTING,
        attemptSubmitting: generation.attemptSubmitting + 1,
      },
    });

    const providerEnabled = await this.providerSpend.assertEnabled(
      generation.providerKey as ProviderKey,
    );
    if (!providerEnabled) {
      await this.failGeneration(generationId, "PROVIDER_DISABLED");
      return;
    }

    try {
      const result = await this.providers.submit(generation);

      if (process.env.NODE_ENV !== "production") {
        this.logger.debug(
          `[DEV] Provider submit result generation=${generationId} hasRequestId=${Boolean(result.requestId)} errorCode=${result.errorCode ?? "none"}`,
        );
      }

      const diagnosticDetail = formatProviderDiagnostic(result.diagnostic);
      if (diagnosticDetail) {
        this.logger.warn(
          `Provider diagnostic generation=${generationId} ${diagnosticDetail}`,
        );
      }

      // A timeout may have created a job that we cannot identify yet, so it
      // still needs reconciliation. A definitive submit failure must not be
      // retried forever with the same payload.
      if (result.ambiguous && result.errorCode === "PROVIDER_TIMEOUT") {
        await this.prisma.generation.update({
          where: { id: generationId },
          data: { status: GenerationStatus.AMBIGUOUS_SUBMISSION },
        });
        await this.outbox.createEvent(
          "generation.poll",
          generationId,
          { generationId, reason: "ambiguous_submission_reconciliation" },
          5000,
        );
        return;
      }

      if (result.ambiguous || !result.requestId) {
        const code = result.errorCode ?? "PROVIDER_JOB_FAILED";
        const detail =
          diagnosticDetail ?? "submit returned no provider request ID";
        this.logger.warn(
          `Submit failed generation=${generationId} code=${code} detail=${detail}`,
        );
        await this.failGeneration(generationId, code, detail);
        return;
      }

      await this.prisma.generation.update({
        where: { id: generationId },
        data: {
          status: GenerationStatus.PROCESSING,
          providerRequestId: result.requestId,
        },
      });

      await this.outbox.createEvent(
        "generation.poll",
        generationId,
        { generationId, requestId: result.requestId },
        POLL_INTERVAL_MS,
      );
    } catch (error) {
      const code = isVideoProviderError(error)
        ? error.code
        : "PROVIDER_JOB_FAILED";
      const detail = this.failureDetailFor(error);
      this.logger.warn(
        `Submit failed generation=${generationId} code=${code} detail=${detail ?? "none"}`,
      );
      await this.outbox.createEvent(
        "generation.submit",
        generationId,
        { generationId, detail },
        5000 * (generation.attemptSubmitting + 1),
      );
    }
  }

  async processPoll(generationId: string) {
    const generation = await this.prisma.generation.findUnique({
      where: { id: generationId },
      include: { model: true },
    });

    if (!generation) {
      throw new NotFoundException(`Generation ${generationId} not found`);
    }

    if (
      generation.status !== GenerationStatus.PROCESSING &&
      generation.status !== GenerationStatus.AMBIGUOUS_SUBMISSION
    ) {
      this.logger.warn(
        `Generation ${generationId} is not in POLLING state: ${generation.status}`,
      );
      return;
    }

    if (generation.attemptPolling >= MAX_POLL_ATTEMPTS) {
      await this.failGeneration(
        generationId,
        "PROVIDER_TIMEOUT",
        `max poll attempts (${MAX_POLL_ATTEMPTS}) exhausted`,
      );
      return;
    }

    if (!generation.providerRequestId) {
      await this.failGeneration(
        generationId,
        "PROVIDER_JOB_FAILED",
        "no provider request ID available for polling",
      );
      return;
    }

    const endpointId = generation.model?.modelId;
    if (!endpointId) {
      await this.failGeneration(
        generationId,
        "GENERATION_FAILED",
        "no model endpoint available for polling",
      );
      return;
    }

    try {
      const result = await this.providers.poll(
        generation.providerRequestId,
        generation.providerKey,
        endpointId,
      );

      if (result.status === "completed" || result.status === "COMPLETED") {
        await this.providerSpend.settle(
          generationId,
          result.costMicros ?? generation.providerCostMicros ?? 0,
        );
        await this.prisma.generation.update({
          where: { id: generationId },
          data: {
            status: GenerationStatus.FINALIZING,
            inputValuesJson: {
              ...(generation.inputValuesJson as Record<string, any> ?? {}),
              _outputUrl: result.outputUrl,
            },
          },
        });

        await this.outbox.createEvent(
          "generation.finalize",
          generationId,
          { generationId, outputUrl: result.outputUrl },
          0,
        );
        return;
      }

      if (result.status === "failed" || result.status === "FAILED") {
        const diagnosticDetail = formatProviderDiagnostic(result.diagnostic);
        const detail = [
          this.safeErrorMessage(new Error(result.error ?? "provider job failed")),
          diagnosticDetail,
        ]
          .filter(Boolean)
          .join(" ");
        if (diagnosticDetail) {
          this.logger.warn(
            `Provider diagnostic generation=${generationId} ${diagnosticDetail}`,
          );
        }
        await this.failGeneration(
          generationId,
          "PROVIDER_JOB_FAILED",
          detail || undefined,
        );
        return;
      }

      await this.outbox.createEvent(
        "generation.poll",
        generationId,
        { generationId, requestId: generation.providerRequestId },
        POLL_INTERVAL_MS,
      );

      await this.prisma.generation.update({
        where: { id: generationId },
        data: { attemptPolling: generation.attemptPolling + 1 },
      });
    } catch (error) {
      const detail = this.failureDetailFor(error);
      this.logger.warn(
        `Poll failed generation=${generationId} detail=${detail ?? "none"}`,
      );
      await this.outbox.createEvent(
        "generation.poll",
        generationId,
        { generationId, requestId: generation.providerRequestId },
        POLL_INTERVAL_MS * 2,
      );
    }
  }

  async processFinalize(generationId: string) {
    const generation = await this.prisma.generation.findUnique({
      where: { id: generationId },
      include: { templateVersion: true, model: true },
    });

    if (!generation) {
      throw new NotFoundException(`Generation ${generationId} not found`);
    }

    if (generation.status !== GenerationStatus.FINALIZING) {
      this.logger.warn(
        `Generation ${generationId} is not in FINALIZING state: ${generation.status}`,
      );
      return;
    }

    if (generation.attemptFinalizing >= MAX_FINALIZE_ATTEMPTS) {
      await this.failGeneration(
        generationId,
        "GENERATION_FAILED",
        `max finalize attempts (${MAX_FINALIZE_ATTEMPTS}) exhausted`,
      );
      return;
    }

    try {
      const outputUrl =
        (generation.inputValuesJson as Record<string, any> ?? {})?._outputUrl ??
        "";

      const assetId = await this.outputStorage.uploadVideo(
        generation.userId,
        outputUrl,
        generationId,
        generation.watermarked,
      );
      const inputValuesJson = this.withoutOutputUrl(generation.inputValuesJson);

      await this.prisma.$transaction(async (tx) => {
        // Poll may already have settled with the provider-reported cost; this
        // is an idempotent fallback for webhook-only completions.
        await this.providerSpend.settle(
          generationId,
          generation.providerCostMicros ?? 0,
          tx as any,
        );

        await tx.generation.update({
          where: { id: generationId },
          data: {
            status: GenerationStatus.COMPLETED,
            outputAssetId: assetId,
            creditsSpent: generation.creditsReserved,
            completedAt: new Date(),
            attemptFinalizing: generation.attemptFinalizing + 1,
            ...(inputValuesJson ? { inputValuesJson } : {}),
          },
        });

        await tx.creditTransaction.create({
          data: {
            userId: generation.userId,
            type: "CAPTURE",
            amount: generation.creditsReserved,
            balanceAfter: 0,
            referenceType: "Generation",
            referenceId: generationId,
            reason: "Generation completed",
          },
        });

        await tx.auditLog.create({
          data: {
            actor: generation.userId,
            action: "generation.complete",
            entity: "Generation",
            entityId: generationId,
            after: { outputAssetId: assetId, creditsSpent: generation.creditsReserved },
          },
        });
      });

      this.logger.log(`Generation ${generationId} completed successfully`);
    } catch (error) {
      const detail = this.failureDetailFor(error);
      this.logger.warn(
        `Finalize failed generation=${generationId} detail=${detail ?? "none"}`,
      );
      await this.outbox.createEvent(
        "generation.finalize",
        generationId,
        { generationId, detail },
        5000 * (generation.attemptFinalizing + 1),
      );
    }
  }

  async handleFALWebhook(
    requestId: string,
    status: string,
    output: any,
    error: any,
  ) {
    const generation = await this.prisma.generation.findUnique({
      where: { providerRequestId: requestId },
    });

    if (!generation) {
      this.logger.warn(`No generation found for FAL request ID: ${requestId}`);
      return;
    }
    const generationId = generation.id;
    if (
      generation.status === GenerationStatus.COMPLETED ||
      generation.status === GenerationStatus.FAILED
    ) {
      this.logger.warn(
        `Generation ${generationId} already terminal: ${generation.status}`,
      );
      return;
    }

    const statusUpper = status.toUpperCase();

    if (statusUpper === "COMPLETED" || statusUpper === "SUCCEEDED") {
      await this.prisma.generation.update({
        where: { id: generationId },
        data: { status: GenerationStatus.FINALIZING },
      });

      const videoUrl = output?.video_url || output?.video || output?.url;
      if (videoUrl) {
        await this.outbox.createEvent(
          "generation.finalize",
          generationId,
          { generationId, outputUrl: videoUrl },
          0,
        );
      } else {
        await this.failGeneration(
          generationId,
          "GENERATION_FAILED",
          "no video URL in provider webhook output",
        );
      }
    } else if (statusUpper === "FAILED") {
      await this.failGeneration(
        generationId,
        "PROVIDER_JOB_FAILED",
        sanitizeLogText(String(error?.message ?? "provider job failed")),
      );
    } else {
      this.logger.log(`Generation ${generationId} FAL status: ${status}`);
    }
  }

  private withoutOutputUrl(value: Prisma.JsonValue | null): Prisma.InputJsonValue | null {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }

    const sanitized = { ...(value as Record<string, unknown>) };
    delete sanitized._outputUrl;
    return sanitized as Prisma.InputJsonValue;
  }

  private async failGeneration(
    generationId: string,
    reason: string,
    detail?: string,
  ) {
    const generation = await this.prisma.generation.findUnique({
      where: { id: generationId },
    });

    if (!generation) return;
    if (
      generation.status === GenerationStatus.COMPLETED ||
      generation.status === GenerationStatus.FAILED
    )
      return;

    await this.prisma.$transaction(async (tx) => {
      await tx.generation.update({
        where: { id: generationId },
        data: {
          status: GenerationStatus.FAILED,
          failureReason: reason,
          completedAt: new Date(),
        },
      });

      // No provider request means the provider could not have charged.
      if (!generation.providerRequestId) {
        await this.providerSpend.release(generationId, tx as any);
      }

      if (generation.creditsReserved > 0) {
        await this.credits.refundCredits(
          {
            userId: generation.userId,
            amount: generation.creditsReserved,
            generationId,
            reason: `Generation failed: ${reason}`,
          },
          tx as any,
        );

        await tx.auditLog.create({
          data: {
            actor: generation.userId,
            action: "generation.fail",
            entity: "Generation",
            entityId: generationId,
            after: { creditsRefunded: generation.creditsReserved, reason },
          },
        });
      }
    });

    this.logger.warn(
      `Generation ${generationId} failed: ${reason}${detail ? ` detail=${detail}` : ""}`,
    );
  }
}

