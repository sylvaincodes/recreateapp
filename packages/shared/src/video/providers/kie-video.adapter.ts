import type { ModelCapabilities } from "../../index.js";
import {
  isVideoProviderError,
  toVideoProviderError,
  VideoProviderError,
} from "./provider-error.js";
import type { ProviderKey } from "./provider-key.js";
import type {
  SubmitVideoInput,
  VideoPollResult,
  VideoProvider,
  VideoRequestContext,
  VideoResult,
  VideoSubmitResult,
} from "./types.js";

export interface KieVideoAdapterOptions {
  credentials?: string;
  providerKey?: ProviderKey;
  baseUrl?: string;
}

const DEFAULT_BASE_URL = "https://api.kie.ai";
const CREATE_TASK_PATH = "/api/v1/jobs/createTask";
const RECORD_INFO_PATH = "/api/v1/jobs/recordInfo";
const SUBMIT_TIMEOUT_MS = 30_000;
const POLL_TIMEOUT_MS = 15_000;

function stringValues(value: unknown): string[] {
  if (typeof value === "string") return value.length > 0 ? [value] : [];
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is string => typeof item === "string" && item.length > 0,
  );
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  return (error as { name?: unknown }).name === "AbortError";
}

function resultUrlsFrom(value: unknown): string[] {
  if (typeof value === "string") {
    try {
      return resultUrlsFrom(JSON.parse(value) as unknown);
    } catch {
      return [];
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const candidate = value as Record<string, unknown>;
  if (Array.isArray(candidate.resultUrls)) {
    return stringValues(candidate.resultUrls);
  }
  return [];
}

export class KieVideoAdapter implements VideoProvider {
  public readonly key: ProviderKey;
  private readonly credentials?: string;
  private readonly baseUrl: string;

  constructor(options: string | KieVideoAdapterOptions = {}) {
    if (typeof options === "string") {
      this.credentials = options || undefined;
      this.key = "KIE";
      this.baseUrl = DEFAULT_BASE_URL;
      return;
    }
    this.credentials = options.credentials || undefined;
    this.key = options.providerKey ?? "KIE";
    this.baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  }

  async submit(input: SubmitVideoInput): Promise<VideoSubmitResult> {
    this.assertConfigured();

    try {
      const payload = await this.request(
        CREATE_TASK_PATH,
        {
          method: "POST",
          body: JSON.stringify({
            model: input.endpointId,
            input: this.buildInput(input),
          }),
        },
        SUBMIT_TIMEOUT_MS,
      );
      const taskId = this.taskIdFrom(payload);
      if (!taskId) {
        return {
          requestId: null,
          ambiguous: true,
          errorCode: "PROVIDER_JOB_FAILED",
        };
      }
      return { requestId: taskId, ambiguous: false };
    } catch (error) {
      if (
        isVideoProviderError(error) &&
        error.code === "PROVIDER_TIMEOUT"
      ) {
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
    this.assertConfigured();
    const payload = await this.fetchTask(context.requestId);
    const data = this.taskData(payload);
    const state = String(data?.state ?? "").toLowerCase();
    const urls = resultUrlsFrom(data?.resultJson ?? data?.response);

    if (state === "success") {
      return {
        status: "COMPLETED",
        outputUrl: urls[0] ?? null,
        error: null,
        costMicros: null,
        raw: payload,
      };
    }
    if (state === "fail") {
      return {
        status: "FAILED",
        outputUrl: null,
        error: "Video provider job failed.",
        costMicros: null,
        raw: payload,
      };
    }
    return {
      status: "PROCESSING",
      outputUrl: null,
      error: null,
      costMicros: null,
      raw: payload,
    };
  }

  async getResult(context: VideoRequestContext): Promise<VideoResult> {
    this.assertConfigured();
    const payload = await this.fetchTask(context.requestId);
    const data = this.taskData(payload);
    const urls = resultUrlsFrom(data?.resultJson ?? data?.response);
    return { videoUrl: urls[0] ?? null, costMicros: null, raw: payload };
  }

  private assertConfigured(): void {
    if (!this.credentials) {
      throw new VideoProviderError(
        "PROVIDER_MISCONFIGURED",
        undefined,
        this.key,
      );
    }
  }

  private async fetchTask(taskId: string): Promise<Record<string, unknown>> {
    const query = new URLSearchParams({ taskId }).toString();
    return this.request(
      `${RECORD_INFO_PATH}?${query}`,
      { method: "GET" },
      POLL_TIMEOUT_MS,
    );
  }

  private async request(
    path: string,
    init: RequestInit,
    timeoutMs: number,
  ): Promise<Record<string, unknown>> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${this.credentials}`,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw this.errorForCode(response.status);
      }

      const payload = (await response.json()) as Record<string, unknown>;
      const code = typeof payload?.code === "number" ? payload.code : 200;
      if (code !== 200) {
        throw this.errorForCode(code);
      }
      return payload;
    } catch (error) {
      if (error instanceof VideoProviderError) throw error;
      if (isAbortError(error)) {
        throw new VideoProviderError("PROVIDER_TIMEOUT", undefined, this.key);
      }
      throw toVideoProviderError(error, "PROVIDER_JOB_FAILED", this.key);
    } finally {
      clearTimeout(timer);
    }
  }

  private errorForCode(code: number): VideoProviderError {
    if (code === 401 || code === 402 || code === 404) {
      return new VideoProviderError(
        "PROVIDER_MISCONFIGURED",
        undefined,
        this.key,
      );
    }
    if (code === 408 || code === 504) {
      return new VideoProviderError("PROVIDER_TIMEOUT", undefined, this.key);
    }
    if (code === 429 || code === 433) {
      return new VideoProviderError(
        "PROVIDER_RATE_LIMITED",
        undefined,
        this.key,
      );
    }
    return new VideoProviderError("PROVIDER_JOB_FAILED", undefined, this.key);
  }

  private taskIdFrom(payload: Record<string, unknown>): string | null {
    const data = payload?.data;
    if (!data || typeof data !== "object") return null;
    const taskId = (data as Record<string, unknown>).taskId;
    return typeof taskId === "string" && taskId.length > 0 ? taskId : null;
  }

  private taskData(
    payload: Record<string, unknown>,
  ): Record<string, unknown> | null {
    const data = payload?.data;
    return data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : null;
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
    if (
      capabilities.durationField &&
      version.durationSec !== undefined &&
      version.durationSec !== null
    ) {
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
      const imageUrls = referenceInputs.flatMap((item) =>
        stringValues(values[item.key]),
      );
      providerInput[capabilities.referenceImagesField] =
        capabilities.referenceImagesIsArray === false
          ? (imageUrls[0] ?? null)
          : imageUrls;
    }

    if (capabilities.sourceVideoField) {
      const sourceInput = (version.inputs ?? []).find(
        (item) => item.mapsTo === "START_FRAME" || item.mapsTo === "END_FRAME",
      );
      let videos = sourceInput ? stringValues(values[sourceInput.key]) : [];
      if (videos.length === 0) {
        videos = (input.referenceVideoUrls ?? []).filter(
          (url) => typeof url === "string" && url.length > 0,
        );
      }
      providerInput[capabilities.sourceVideoField] =
        capabilities.sourceVideoIsArray ? videos : (videos[0] ?? null);
    }

    if (capabilities.extraParams) {
      Object.assign(providerInput, capabilities.extraParams);
    }

    return providerInput;
  }
}
