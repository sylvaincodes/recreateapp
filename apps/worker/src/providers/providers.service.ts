import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  compilePrompt,
  resolveInputValues,
  type ModelCapabilities,
} from "@repo/shared";
import type {
  ProviderDiagnostic,
  ProviderKey,
  VideoProviderRegistry,
} from "@repo/shared/video";
import { VIDEO_PROVIDER_REGISTRY } from "../video-providers/video-providers.module.js";

export interface SubmitResult {
  requestId: string | null;
  ambiguous: boolean;
  errorCode?: string;
  diagnostic?: ProviderDiagnostic;
}

export interface PollResult {
  status: string;
  outputUrl?: string | null;
  error?: string | null;
  costMicros?: number | null;
  diagnostic?: ProviderDiagnostic;
}

export interface FinalizeResult {
  assetId: string;
}

@Injectable()
export class ProvidersService {
  constructor(
    @Inject(VIDEO_PROVIDER_REGISTRY)
    private readonly providers: VideoProviderRegistry,
  ) {}

  async submit(generation: any): Promise<SubmitResult> {
    const providerKey = generation.providerKey as ProviderKey;
    const provider = this.providers.resolve(providerKey);
    const model = generation.model;
    const endpointId = model?.modelId;
    if (!endpointId) {
      throw new NotFoundException("Generation model endpoint is missing");
    }

    const capabilities = (model?.capabilities as ModelCapabilities) ?? {};
    const version = generation.templateVersion ?? {};
    const rawInputValues: Record<string, unknown> = generation.inputValuesJson ?? {};
    const inputs = (version.inputs ?? []).map((input: any) => ({
      key: input.key,
      type: input.type,
      mapsTo: input.mapsTo,
      slot: input.slot,
      config: input.config,
    }));
    const { values: inputValues } = resolveInputValues(
      version.inputs ?? [],
      rawInputValues,
    );

    const compiled = compilePrompt({
      template: version.promptTemplate ?? "",
      values: inputValues,
      inputs,
      capabilities: {
        maxReferenceImages: capabilities.maxReferenceImages,
        referenceSyntax: capabilities.referenceSyntax,
      },
    });

    const result = await provider.submit({
      providerKey,
      endpointId,
      capabilities,
      templateVersion: version,
      inputValues,
      compiledPrompt: compiled.prompt,
      referenceVideoUrls: [],
    });

    return {
      requestId: result.requestId ?? null,
      ambiguous: result.ambiguous,
      errorCode: result.errorCode,
      diagnostic: result.diagnostic,
    };
  }

  async poll(
    requestId: string,
    providerKey: string,
    endpointId: string,
  ): Promise<PollResult> {
    const provider = this.providers.resolve(providerKey);
    const result = await provider.poll({
      providerKey: providerKey as ProviderKey,
      endpointId,
      requestId,
    });

    return {
      status: result.status,
      outputUrl: result.outputUrl ?? null,
      error: result.error ?? null,
      costMicros: result.costMicros ?? null,
      diagnostic: result.diagnostic,
    };
  }

  async finalize(
    _generation: any,
    _templateVersion: any,
    _model: any,
  ): Promise<FinalizeResult> {
    throw new NotFoundException("Use OutputStorageService for finalize");
  }
}
