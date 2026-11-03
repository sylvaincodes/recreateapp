import { fal } from "@fal-ai/client";
import {
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import type { ModelCapabilities } from "@repo/shared";
import { PrismaService } from "../prisma/prisma.service.js";

export interface SubmitResult {
  requestId: string;
  ambiguous: boolean;
}

export interface PollResult {
  status: string;
  outputUrl?: string;
  error?: string;
}

export interface FinalizeResult {
  assetId: string;
}

@Injectable()
export class ProvidersService {

  private readonly logger = new Logger(ProvidersService.name);

  constructor(private readonly prisma: PrismaService) {}

  async submit(generation: any): Promise<SubmitResult> {
    const model = generation.model;
    const capabilities = (model?.capabilities as ModelCapabilities) ?? {};
    const promptField = capabilities.promptField ?? "prompt";
    const version = generation.templateVersion;
    const inputValues = generation.inputValuesJson ?? {};

    // Compile prompt using template inputs
    const prompt = this.compilePrompt(version, inputValues, capabilities);

    // Build FAL input based on capabilities
    const falInput: Record<string, any> = {};

    // Prompt field
    if (promptField) {
      falInput[promptField] = prompt;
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
    const referenceInputs = version.inputs?.filter(
      (input: any) =>
        input.mapsTo === "REFERENCE_IMAGE" || input.type === "IMAGE",
    ) ?? [];

    if (referenceInputs.length > 0 && capabilities.referenceImagesField) {
      const imageUrls: string[] = [];
      for (const input of referenceInputs) {
        const value = inputValues[input.key];
        if (value) {
          const urls = Array.isArray(value) ? value : [value];
          imageUrls.push(...urls);
        }
      }

      if (capabilities.referenceImagesIsArray) {
        falInput[capabilities.referenceImagesField] = imageUrls;
      } else {
        falInput[capabilities.referenceImagesField] = imageUrls[0] ?? null;
      }
    }

    // Source video
    if (capabilities.sourceVideoField) {
      const sourceInput = version.inputs?.find(
        (input: any) =>
          input.mapsTo === "START_FRAME" || input.mapsTo === "END_FRAME",
      );
      if (sourceInput) {
        const value = inputValues[sourceInput.key];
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

    // Extra params from model config
    if (capabilities.extraParams) {
      Object.assign(falInput, capabilities.extraParams);
    }

    // Submit to FAL
    fal.config({ credentials: process.env.FAL_KEY });

    let response: any;
    let ambiguous = false;

    try {
     response = await fal.queue.submit(generation.model.modelId, {
  input: falInput,
});
    } catch (error) {
      const err = error as Error;
      if (err.message.includes("timeout") || err.message.includes("ETIMEDOUT")) {
        ambiguous = true;
        response = { request_id: null };
      } else {
        throw error;
      }
    }

    const requestId =
      response?.request_id ??
      response?.id ??
      response?.requestId ??
      null;

    if (!requestId) {
      ambiguous = true;
    }

    return { requestId, ambiguous };
  }

  async poll(requestId: string, providerKey: string): Promise<PollResult> {
    fal.config({ credentials: process.env.FAL_KEY });

    const status = await fal.queue.status(providerKey, {
  requestId,
});
    const statusData = status as any;

    const statusStr = statusData.status ?? statusData.state ?? "unknown";
    const outputUrl = this.extractOutputUrl(statusData);

    if (!outputUrl) {
  throw new Error("FAL completed without returning a video URL");
}

    const error = statusData.error ?? statusData.failure_reason;

    return { status: statusStr, outputUrl, error };
  }

  async finalize(
    generation: any,
    templateVersion: any,
    model: any,
  ): Promise<FinalizeResult> {
    // The finalize service will handle R2 upload
    // This is called from the generation processor
    throw new NotFoundException("Use OutputStorageService for finalize");
  }

  private compilePrompt(
    version: any,
    inputValues: Record<string, any>,
    capabilities: ModelCapabilities,
  ): string {
    const promptTemplate = version.promptTemplate ?? "";
    const inputs = version.inputs ?? [];

    let prompt = promptTemplate;

    for (const input of inputs) {
      const key = input.key;
      const value = inputValues[key];

      if (value === undefined || value === null) continue;

      const mapsTo = input.mapsTo?.toUpperCase() ?? "";

      if (mapsTo === "PROMPT_TEXT" || mapsTo === "") {
        // Text placeholder replacement
        const placeholder = `{{${key}}}`;
        prompt = prompt.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), String(value));
      } else if (mapsTo === "REFERENCE_IMAGE") {
        // Image reference token
        const syntax = capabilities.referenceSyntax;
        if (syntax) {
          const slot = input.slot ?? 0;
          const token = syntax.token.replace("{n}", String(syntax.startIndex + slot));
          prompt = prompt.replace(new RegExp(`@${key}`, "g"), token);
        }
      }
    }

    return prompt;
  }

  private extractOutputUrl(result: any): string | null {
    if (!result || typeof result !== "object") return null;

    if (typeof result.video_url === "string") return result.video_url;
    if (typeof result.video === "string") return result.video;
    if (typeof result.url === "string") return result.url;
    if (Array.isArray(result.video)) return result.video[0] ?? null;
    if (result.video && typeof result.video.url === "string") return result.video.url;

    return null;
  }
}

