import {
  toVideoProviderError,
  VideoProviderError,
  type ProviderErrorCode,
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

export interface MockPollStep {
  status: string;
  outputUrl?: string | null;
  error?: string | null;
  fail?: boolean;
}

export interface MockVideoAdapterOptions {
  providerKey?: ProviderKey;
  requestIds?: string[];
  pollSteps?: MockPollStep[];
  videoUrl?: string;
  costMicros?: number;
  ambiguousSubmit?: boolean;
  ambiguousErrorCode?: ProviderErrorCode;
  submitErrorCode?: ProviderErrorCode;
}

export class MockVideoAdapter implements VideoProvider {
  public readonly key: ProviderKey;
  private readonly requestIds: string[];
  private readonly pollSteps: MockPollStep[];
  private readonly videoUrl: string;
  private readonly costMicros?: number;
  private readonly ambiguousSubmit: boolean;
  private readonly ambiguousErrorCode?: ProviderErrorCode;
  private readonly submitErrorCode?: ProviderErrorCode;
  private submitCount = 0;

  constructor(options: MockVideoAdapterOptions = {}) {
    this.key = options.providerKey ?? "FAL";
    this.requestIds = options.requestIds ?? ["mock-request-1"];
    this.pollSteps = options.pollSteps ?? [{ status: "COMPLETED" }];
    this.videoUrl = options.videoUrl ?? "https://mock.example.com/video.mp4";
    this.costMicros = options.costMicros;
    this.ambiguousSubmit = options.ambiguousSubmit ?? false;
    this.ambiguousErrorCode = options.ambiguousErrorCode;
    this.submitErrorCode = options.submitErrorCode;
  }

  async submit(_input: SubmitVideoInput): Promise<VideoSubmitResult> {
    if (this.submitErrorCode) {
      throw new VideoProviderError(this.submitErrorCode, undefined, this.key);
    }
    if (this.ambiguousSubmit) {
      return { requestId: null, ambiguous: true, errorCode: this.ambiguousErrorCode };
    }
    const requestId = this.requestIds[this.submitCount] ?? this.requestIds.at(-1) ?? null;
    this.submitCount += 1;
    return { requestId, ambiguous: requestId === null };
  }

  async poll(_context: VideoRequestContext): Promise<VideoPollResult> {
    const step = this.pollSteps.shift() ?? { status: "COMPLETED" };
    if (step.fail) {
      throw toVideoProviderError(new Error("mock failure"), "PROVIDER_JOB_FAILED", this.key);
    }
    return {
      status: step.status,
      outputUrl: step.outputUrl ?? null,
      error: step.error ?? null,
      costMicros: this.costMicros,
    };
  }

  async getResult(_context: VideoRequestContext): Promise<VideoResult> {
    return {
      videoUrl: this.videoUrl,
      costMicros: this.costMicros,
      raw: { video_url: this.videoUrl },
    };
  }
}
