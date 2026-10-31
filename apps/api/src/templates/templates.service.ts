import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  Prisma,
  TemplateInputType,
  TemplateMode,
  TemplateStatus,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import type {
  CreateTemplateDto,
  TemplateInputPayload,
} from "./template.schemas.js";

const templateInputInclude = {
  inputs: { orderBy: { sortOrder: "asc" as const } },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function canonicalConfig(input: TemplateInputPayload) {
  return input.config ?? input.configJson ?? {};
}

function canonicalMapsTo(input: TemplateInputPayload) {
  const mapsTo = input.mapsTo ?? input.maps_to;

  if (!mapsTo) {
    return { kind: "prompt_text" };
  }

  return {
    kind: mapsTo.kind ?? "prompt_text",
    ...(mapsTo.slot !== undefined ? { slot: mapsTo.slot } : {}),
    ...(mapsTo.prompt_hint !== undefined || mapsTo.promptHint !== undefined
      ? { prompt_hint: mapsTo.prompt_hint ?? mapsTo.promptHint }
      : {}),
    ...(mapsTo.parameter_key !== undefined || mapsTo.parameterKey !== undefined
      ? { parameter_key: mapsTo.parameter_key ?? mapsTo.parameterKey }
      : {}),
    ...(mapsTo.fragment !== undefined ? { fragment: mapsTo.fragment } : {}),
  };
}

function toInputDto(input: any) {
  const config = isRecord(input.configJson) ? input.configJson : {};
  const mapsTo = isRecord(input.mapsToJson)
    ? input.mapsToJson
    : { kind: "prompt_text" };

  return {
    id: input.id,
    key: input.key,
    type: String(input.type).toLowerCase(),
    label: input.label,
    helpText: input.helpText,
    required: input.required,
    sortOrder: input.sortOrder,
    configJson: config,
    mapsToJson: mapsTo,
    config,
    mapsTo,
  };
}

function toVersionDto(version: any) {
  const settings = isRecord(version.settingsJson) ? version.settingsJson : {};
  const inputs = Array.isArray(version.inputs)
    ? version.inputs.map(toInputDto)
    : [];

  return {
    id: version.id,
    templateId: version.templateId,
    versionNumber: version.versionNumber,
    name: version.name,
    description: version.description ?? "",
    providerKey: version.providerKey,
    modelId: version.modelId,
    mode: version.mode,
    sourceVideoUrl: version.sourceVideoUrl,
    previewVideoUrl:
      version.previewVideoUrl ??
      (typeof settings.previewVideoUrl === "string"
        ? settings.previewVideoUrl
        : null),
    posterUrl:
      version.posterUrl ??
      (typeof settings.posterUrl === "string" ? settings.posterUrl : null),
    aspectRatio: version.aspectRatio,
    durationSeconds: version.durationSeconds,
    creditCost: version.creditCost,
    promptTemplate: version.promptTemplate,
    negativePrompt: version.negativePrompt ?? "",
    settingsJson: settings,
    inputSchemaJson: version.inputSchemaJson ?? inputs,
    providerBindingsJson: version.providerBindingsJson ?? null,
    inputs,
    status: version.status,
    publishedAt: version.publishedAt,
    createdAt: version.createdAt,
    updatedAt: version.updatedAt,
  };
}

function toTemplateDto(template: any) {
  const activeVersion =
    template.publishedVersion ??
    (Array.isArray(template.versions) ? template.versions[0] : null);

  return {
    id: template.id,
    slug: template.slug,
    category: template.category,
    categoryId: null,
    status: template.status,
    publishedVersionId: template.publishedVersionId,
    createdAt: template.createdAt,
    updatedAt: template.updatedAt,
    activeVersion: activeVersion ? toVersionDto(activeVersion) : null,
    versions: Array.isArray(template.versions)
      ? template.versions.map(toVersionDto)
      : undefined,
    generationCount: 0,
  };
}

@Injectable()
export class TemplatesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const templates = await this.prisma.template.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        publishedVersion: { include: templateInputInclude },
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          include: templateInputInclude,
        },
      },
    });

    return templates.map(toTemplateDto);
  }

  async getById(id: string) {
    const template = await this.prisma.template.findUnique({
      where: { id },
      include: {
        publishedVersion: { include: templateInputInclude },
        versions: {
          orderBy: { versionNumber: "desc" },
          include: templateInputInclude,
        },
      },
    });

    if (!template) {
      throw new NotFoundException("Template not found");
    }

    return toTemplateDto(template);
  }

  async create(input: CreateTemplateDto) {
    const providerKey = input.providerKey ?? "FAL";
    const model = await this.prisma.providerModel.findUnique({
      where: {
        providerKey_modelId: {
          providerKey,
          modelId: input.modelId,
        },
      },
    });

    if (!model) {
      throw new BadRequestException(
        `Unknown provider model: ${providerKey}/${input.modelId}`,
      );
    }

    if (model.status !== "ACTIVE") {
      throw new BadRequestException("The selected provider model is inactive");
    }

    const slug = input.slug ?? slugify(input.name);
    if (!slug) {
      throw new BadRequestException("A valid slug is required");
    }

    const existing = await this.prisma.template.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException("A template with this slug already exists");
    }

    const inputs = input.inputs ?? [];
    const seenKeys = new Set<string>();
    for (const item of inputs) {
      const key = item.key.toLowerCase();
      if (seenKeys.has(key)) {
        throw new BadRequestException(`Duplicate input key: ${item.key}`);
      }
      seenKeys.add(key);
    }

    const status: TemplateStatus = input.publishImmediately
      ? TemplateStatus.PUBLISHED
      : TemplateStatus.DRAFT;
    const publishedAt =
      status === TemplateStatus.PUBLISHED ? new Date() : null;
    const mode: TemplateMode = input.mode ?? model.mode;

    const canonicalInputs = inputs.map((item, index) => {
      const config = canonicalConfig(item);
      const mapsTo = canonicalMapsTo(item);
      return {
        key: item.key,
        type: item.type as TemplateInputType,
        label: item.label,
        helpText: item.helpText ?? item.help_text,
        required: item.required ?? true,
        sortOrder: item.sortOrder ?? item.sort_order ?? index,
        config,
        mapsTo,
      };
    });

    const inputSchema = canonicalInputs.map((item) => ({
      key: item.key,
      type: item.type.toLowerCase(),
      label: item.label,
      help_text: item.helpText,
      required: item.required,
      sort_order: item.sortOrder,
      config: item.config,
      maps_to: item.mapsTo,
    }));

    const settingsJson = {
      ...(input.settingsJson ?? {}),
      ...(input.category ? { category: input.category } : {}),
      ...(input.previewVideoUrl
        ? { previewVideoUrl: input.previewVideoUrl }
        : {}),
      ...(input.posterUrl ? { posterUrl: input.posterUrl } : {}),
    };

    const providerBindingsJson = input.providerBindingsJson ?? {
      promptField: model.promptField,
      sourceVideoField: model.sourceVideoField,
      sourceVideoIsArray: model.sourceVideoIsArray,
      negativePromptField: model.negativePromptField,
      aspectRatioField: model.aspectRatioField,
      durationField: model.durationField,
      durationValueType: model.durationValueType,
      resolutionField: model.resolutionField,
      extraParams: model.extraParamsJson ?? {},
    };

    const aspectRatio =
      input.aspectRatio ??
      (Array.isArray(model.aspectRatiosJson) &&
      typeof model.aspectRatiosJson[0] === "string"
        ? model.aspectRatiosJson[0]
        : "9:16");

    const firstDuration = Array.isArray(model.durationsJson)
      ? model.durationsJson[0]
      : undefined;
    const durationSeconds =
      input.durationSeconds ??
      (typeof firstDuration === "number" ? firstDuration : 10);

    try {
      const template = await this.prisma.$transaction(async (tx) => {
        const created = await tx.template.create({
          data: {
            slug,
            category: input.category ?? null,
            status,
          },
        });

        const version = await tx.templateVersion.create({
          data: {
            templateId: created.id,
            versionNumber: 1,
            name: input.name,
            description: input.description ?? null,
            providerKey,
            modelId: input.modelId,
            mode,
            sourceVideoUrl: input.sourceVideoUrl || null,
            previewVideoUrl: input.previewVideoUrl || null,
            posterUrl: input.posterUrl || null,
            aspectRatio,
            durationSeconds,
            creditCost: input.creditCost ?? 10,
            promptTemplate: input.promptTemplate,
            negativePrompt: input.negativePrompt || null,
            settingsJson,
            inputSchemaJson: inputSchema as Prisma.InputJsonValue,
            providerBindingsJson:
              providerBindingsJson as Prisma.InputJsonValue,
            status,
            publishedAt,
            inputs: {
              create: canonicalInputs.map((item) => ({
                key: item.key,
                type: item.type,
                label: item.label,
                helpText: item.helpText ?? null,
                required: item.required,
                sortOrder: item.sortOrder,
                configJson: item.config as Prisma.InputJsonValue,
                mapsToJson: item.mapsTo as Prisma.InputJsonValue,
              })),
            },
          },
        });

        if (status === TemplateStatus.PUBLISHED) {
          await tx.template.update({
            where: { id: created.id },
            data: { publishedVersionId: version.id },
          });
        }

        return tx.template.findUniqueOrThrow({
          where: { id: created.id },
          include: {
            publishedVersion: { include: templateInputInclude },
            versions: {
              orderBy: { versionNumber: "desc" },
              include: templateInputInclude,
            },
          },
        });
      });

      return toTemplateDto(template);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException(
          "A template with this slug already exists",
        );
      }
      throw error;
    }
  }
}
