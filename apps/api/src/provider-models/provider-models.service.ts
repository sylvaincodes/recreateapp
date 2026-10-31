import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { ProviderModel } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CreateProviderModelDto,
  UpdateProviderModelDto,
} from "./provider-model.schemas.js";

function asJson(value: Record<string, unknown> | null | undefined) {
  return value === undefined
    ? undefined
    : value === null
      ? Prisma.DbNull
      : (value as Prisma.InputJsonValue);
}

function asJsonArray(value: unknown) {
  return Array.isArray(value) ? value : [];
}

function toDto(model: ProviderModel) {
  return {
    id: model.id,
    providerKey: model.providerKey,
    displayName: model.displayName,
    modelId: model.modelId,
    mode: model.mode,
    status: model.status,
    promptField: model.promptField,
    sourceVideoField: model.sourceVideoField,
    sourceVideoIsArray: model.sourceVideoIsArray,
    negativePromptField: model.negativePromptField,
    aspectRatioField: model.aspectRatioField,
    durationField: model.durationField,
    durationValueType: model.durationValueType,
    resolutionField: model.resolutionField,
    aspectRatios: asJsonArray(model.aspectRatiosJson),
    durations: asJsonArray(model.durationsJson),
    resolutions: asJsonArray(model.resolutionsJson),
    extraParams: model.extraParamsJson ?? null,
    docsUrl: model.docsUrl,
    notes: model.notes,
    createdAt: model.createdAt,
    updatedAt: model.updatedAt,
  };
}

@Injectable()
export class ProviderModelsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(filters: { status?: string; mode?: string } = {}) {
    const where: Prisma.ProviderModelWhereInput = {};

    if (
      filters.status === "ACTIVE" ||
      filters.status === "INACTIVE"
    ) {
      where.status = filters.status;
    }

    if (
      filters.mode === "TEXT_TO_VIDEO" ||
      filters.mode === "IMAGE_TO_VIDEO" ||
      filters.mode === "VIDEO_TO_VIDEO" ||
      filters.mode === "REFERENCE_TO_VIDEO"
    ) {
      where.mode = filters.mode;
    }

    const models = await this.prisma.providerModel.findMany({
      where,
      orderBy: [{ providerKey: "asc" }, { displayName: "asc" }],
    });

    return models.map(toDto);
  }

  async getById(id: string) {
    const model = await this.prisma.providerModel.findUnique({ where: { id } });
    if (!model) {
      throw new NotFoundException("Provider model not found");
    }
    return toDto(model);
  }

  async create(input: CreateProviderModelDto) {
    try {
      const model = await this.prisma.providerModel.create({
        data: {
          providerKey: input.providerKey ?? "FAL",
          displayName: input.displayName,
          modelId: input.modelId,
          mode: input.mode ?? "VIDEO_TO_VIDEO",
          status: input.status ?? "ACTIVE",
          promptField: input.promptField ?? "prompt",
          sourceVideoField:
            input.sourceVideoField === undefined
              ? "video_url"
              : input.sourceVideoField,
          sourceVideoIsArray: input.sourceVideoIsArray ?? false,
          negativePromptField: input.negativePromptField,
          aspectRatioField: input.aspectRatioField,
          durationField: input.durationField,
          durationValueType: input.durationValueType ?? "number",
          resolutionField: input.resolutionField,
          ...(input.aspectRatios !== undefined
            ? { aspectRatiosJson: input.aspectRatios }
            : {}),
          ...(input.durations !== undefined
            ? { durationsJson: input.durations }
            : {}),
          ...(input.resolutions !== undefined
            ? { resolutionsJson: input.resolutions }
            : {}),
          ...(input.extraParams !== undefined
            ? {
                extraParamsJson: asJson(input.extraParams),
              }
            : {}),
          docsUrl: input.docsUrl || null,
          notes: input.notes || null,
        },
      });

      return toDto(model);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "A model with this provider and model ID already exists",
        );
      }
      throw error;
    }
  }

  async update(id: string, input: UpdateProviderModelDto) {
    const existing = await this.prisma.providerModel.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException("Provider model not found");
    }

    try {
      const model = await this.prisma.providerModel.update({
        where: { id },
        data: {
          providerKey: input.providerKey,
          displayName: input.displayName,
          modelId: input.modelId,
          mode: input.mode,
          status: input.status,
          promptField: input.promptField,
          sourceVideoField: input.sourceVideoField,
          sourceVideoIsArray: input.sourceVideoIsArray,
          negativePromptField: input.negativePromptField,
          aspectRatioField: input.aspectRatioField,
          durationField: input.durationField,
          durationValueType: input.durationValueType,
          resolutionField: input.resolutionField,
          ...(input.aspectRatios !== undefined
            ? { aspectRatiosJson: input.aspectRatios }
            : {}),
          ...(input.durations !== undefined
            ? { durationsJson: input.durations }
            : {}),
          ...(input.resolutions !== undefined
            ? { resolutionsJson: input.resolutions }
            : {}),
          ...(input.extraParams !== undefined
            ? { extraParamsJson: asJson(input.extraParams) }
            : {}),
          docsUrl:
            input.docsUrl === undefined ? undefined : input.docsUrl || null,
          notes: input.notes === undefined ? undefined : input.notes || null,
        },
      });

      return toDto(model);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "A model with this provider and model ID already exists",
        );
      }
      throw error;
    }
  }
}
