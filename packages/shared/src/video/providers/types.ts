import type { ModelCapabilities } from "../../index.js";
import type { ProviderDiagnostic, ProviderErrorCode } from "./provider-error.js";
import type { ProviderKey } from "./provider-key.js";

export interface VideoTemplateInput {
  key: string;
  type?: string | null;
  mapsTo?: string | null;
  slot?: number | null;
}

export interface VideoTemplateVersion {
  promptTemplate?: string | null;
  negativePrompt?: string | null;
  aspectRatio?: string | null;
  durationSec?: number | string | null;
  resolution?: string | null;
  inputs?: VideoTemplateInput[];
  previewAssetId?: string | null;
}

export interface SubmitVideoInput {
  providerKey: ProviderKey;
  endpointId: string;
  capabilities?: Partial<ModelCapabilities> | null;
  templateVersion: VideoTemplateVersion;
  inputValues: Record<string, unknown>;
  compiledPrompt?: string;
  referenceVideoUrls?: string[];
}

export interface VideoRequestContext {
  providerKey: ProviderKey;
  endpointId: string;
  requestId: string;
}

export interface VideoSubmitResult {
  requestId: string | null;
  ambiguous: boolean;
  errorCode?: ProviderErrorCode;
  diagnostic?: ProviderDiagnostic;
}

export interface VideoPollResult {
  status: string;
  outputUrl?: string | null;
  error?: string | null;
  costMicros?: number | null;
  raw?: unknown;
  diagnostic?: ProviderDiagnostic;
}

export interface VideoResult {
  videoUrl: string | null;
  costMicros?: number | null;
  raw: unknown;
}

export interface VideoProvider {
  readonly key: ProviderKey;
  submit(input: SubmitVideoInput): Promise<VideoSubmitResult>;
  poll(context: VideoRequestContext): Promise<VideoPollResult>;
  getResult(context: VideoRequestContext): Promise<VideoResult>;
}
