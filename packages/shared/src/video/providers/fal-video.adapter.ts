import { fal } from "@fal-ai/client";
import type { ModelCapabilities } from "../../index.js";
import {
  isProviderTimeout,
  toVideoProviderError,
  VideoProviderError,
  type ProviderErrorCode,
} from "./provider-error.js";
import { type ProviderKey } from "./provider-key.js";
import type {
  SubmitVideoInput,
  VideoPollResult,
  VideoProvider,
  VideoRequestContext,
  VideoResult,
  VideoSubmitResult,
} from "./types.js";

export interface FalVideoAdapterOptions {
  credentials?: string;
  providerKey?: ProviderKey;
}

function stringValues(value: unknown): string[] {
  if (typeof value === "string") return value.length > 0 ? [value] : [];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

function numericValue(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? value
    : null;
}

function extractCostMicros(result: unknown): number | null {
  if (!result || typeof result !== "object") return null;
  const candidate = result as Record<string, unknown>;
  const directMicros = numericValue(candidate.costMicros);
  if (directMicros !== null) return Math.round(directMicros);

  const cost = candidate.cost;
  if (cost && typeof cost === "object") {
    const costRecord = cost as Record<string, unknown>;
    const micros = numericValue(costRecord.totalMicros);
    if (micros !== null) return Math.round(micros);
    const totalUsd = numericValue(costRecord.total);
    if (totalUsd !== null) return Math.round(totalUsd * 1_000_000);
  }

  const usd = numericValue(candidate.cost_usd);
  return usd === null ? null : Math.round(usd * 1_000_000);
}

export class FalVideoAdapter implements VideoProvider {
  public readonly key: ProviderKey;
  private readonly credentials?: string;

  constructor(options: string | FalVideoAdapterOptions = {}) {
    if (typeof options === "string") {
      this.credentials = options || undefined;
      this.key = "FAL";
      return;
    }
    this.credentials = options.credentials || undefined;
    this.key = options.providerKey ?? "FAL";
  }

  async submit(input: SubmitVideoInput): Promise<VideoSubmitResult> {
    this.configure();

    try {
      const response = await fal.queue.submit(input.endpointId, {
        input: this.buildInput(input),
      });
      const responseRecord = response as unknown as Record<string, unknown>;
      const requestId =
        typeof responseRecord.request_id === "string"
          ? responseRecord.request_id
          : typeof responseRecord.id === "string"
            ? responseRecord.id
            : typeof responseRecord.requestId === "string"
              ? responseRecord.requestId
              : null;

      if (!requestId) {
        return { requestId: null, ambiguous: true, errorCode: "PROVIDER_JOB_FAILED" };
      }
      return { requestId, ambiguous: false };
    } catch (error) {
      if (isProviderTimeout(error)) {
        return {
          requestId: null,
          ambiguous: true,
          errorCode: "PROVIDER_TIMEOUT",
        };
      }
      throw toVideoProviderError(error, "PROVIDER_JOB_FAILED", input.providerKey);
    }
  }

  async poll(context: VideoRequestContext): Promise<VideoPollResult> {
    this.configure();

    try {
      const status = await fal.queue.status(context.endpointId, {
        requestId: context.requestId,
      });
      const statusData = status as unknown as Record<string, unknown>;
      const rawStatus = statusData.status ?? statusData.state ?? "unknown";
      const outputUrl = this.extractVideoUrl(statusData);
      const hasError = statusData.error !== undefined || statusData.failure_reason !== undefined;

      return {
        status: String(rawStatus),
        outputUrl: outputUrl ?? null,
        error: hasError ? "Video provider job failed." : null,
        costMicros: extractCostMicros(statusData),
        raw: statusData,
      };
    } catch (error) {
      throw toVideoProviderError(error, "PROVIDER_JOB_FAILED", context.providerKey);
    }
  }

  async getResult(context: VideoRequestContext): Promise<VideoResult> {
    this.configure();

    try {
      const response = await fal.queue.result(context.endpointId, {
        requestId: context.requestId,
      });
      const raw =
        response && typeof response === "object" && "data" in response
          ? (response as { data: unknown }).data
          : response;
      return {
        videoUrl: this.extractVideoUrl(raw),
        costMicros: extractCostMicros(raw),
        raw,
      };
    } catch (error) {
      throw toVideoProviderError(error, "PROVIDER_JOB_FAILED", context.providerKey);
    }
  }

  private configure(): void {
    if (!this.credentials) {
      throw new VideoProviderError("PROVIDER_MISCONFIGURED", undefined, this.key);
    }
    fal.config({ credentials: this.credentials });
  }

  private buildInput(input: SubmitVideoInput): Record<string, unknown> {
    const capabilities: Partial<ModelCapabilities> = input.capabilities ?? {};
    const values = input.inputValues ?? {};
    const version = input.templateVersion ?? {};
    const providerInput: Record<string, unknown> = {};

    if (capabilities.promptField) {
      providerInput[capabilities.promptField] =
        input.compiledPrompt ?? version.promptTemplate ?? "";
    }
    if (capabilities.negativePromptField && version.negativePrompt) {
      providerInput[capabilities.negativePromptField] = version.negativePrompt;
    }
    if (capabilities.aspectRatioField && version.aspectRatio) {
      providerInput[capabilities.aspectRatioField] = version.aspectRatio;
    }
    if (capabilities.durationField && version.durationSec !== undefined && version.durationSec !== null) {
      providerInput[capabilities.durationField] =
        capabilities.durationValueType === "string"
          ? `${version.durationSec}`
          : version.durationSec;
    }
    if (capabilities.resolutionField && version.resolution) {
      providerInput[capabilities.resolutionField] = version.resolution;
    }

    const referenceInputs = (version.inputs ?? []).filter(
      (item) => item.mapsTo === "REFERENCE_IMAGE" || item.type === "IMAGE",
    );
    if (referenceInputs.length > 0 && capabilities.referenceImagesField) {
      const imageUrls = referenceInputs.flatMap((item) => stringValues(values[item.key]));
      providerInput[capabilities.referenceImagesField] = capabilities.referenceImagesIsArray
        ? imageUrls
        : (imageUrls[0] ?? null);
    }

    if (capabilities.sourceVideoField) {
      const sourceInput = (version.inputs ?? []).find(
        (item) => item.mapsTo === "START_FRAME" || item.mapsTo === "END_FRAME",
      );
      let videos = sourceInput ? stringValues(values[sourceInput.key]) : [];
      if (videos.length === 0) {
        videos = (input.referenceVideoUrls ?? []).filter((url) => typeof url === "string" && url.length > 0);
      }
      providerInput[capabilities.sourceVideoField] = capabilities.sourceVideoIsArray
        ? videos
        : (videos[0] ?? null);
    }

    if (capabilities.extraParams) {
      Object.assign(providerInput, capabilities.extraParams);
    }

    return providerInput;
  }

  private extractVideoUrl(result: unknown): string | null {
    if (!result || typeof result !== "object") return null;
    const candidate = result as Record<string, unknown>;

    if (typeof candidate.video_url === "string") return candidate.video_url;
    if (typeof candidate.video === "string") return candidate.video;
    if (typeof candidate.url === "string") return candidate.url;
    if (Array.isArray(candidate.video)) {
      const first = candidate.video[0];
      return typeof first === "string" ? first : null;
    }
    if (
      candidate.video &&
      typeof candidate.video === "object" &&
      typeof (candidate.video as { url?: unknown }).url === "string"
    ) {
      return (candidate.video as { url: string }).url;
    }
    return null;
  }
}

export const PROVIDER_ERROR_CODE_FROM_FAL_STATUS: Record<number, ProviderErrorCode> = {
  429: "PROVIDER_RATE_LIMITED",
};
