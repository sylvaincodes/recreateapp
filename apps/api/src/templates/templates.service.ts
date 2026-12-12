import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma, type TemplateStatus } from "@prisma/client";
import {
  isReservedSlug,
  normalizeSlug,
  referenceVideoFormatFromMimeType,
  referenceVideoSecondsFromVersion,
  resolvePricingSnapshot,
  resolveReferenceVideoLimits,
  resolveTemplatePricingContext,
  suggestSlug,
  validateInputDefaultValue,
  validateReferenceVideoMetadata,
  validateTemplateBindings,
  type AdminTemplate,
  type AdminTemplateVersion,
  type Category,
  type CreateTemplateInput,
  type CreditTierName,
  type ModelCapabilities,
  type PaginatedAdminTemplates,
  type PaginatedResponse,
  type PromptBindingInput,
  type PublishTemplateInput,
  type TemplateVersionState,
  type UpdateTemplateInput
} from "@repo/shared";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { toCursorPage } from "../common/pagination.js";
import { MarkupOverridesService } from "../markup-overrides/markup-overrides.service.js";
import { PricingSettingsService } from "../pricing-settings/pricing-settings.service.js";
import { PrismaService } from "../prisma/prisma.service.js";

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

const templateListInclude = {
  category: true,
  publishedVersion: {
    include: {
      inputs: true,
      posterAsset: true,
      previewAsset: true,
      model: { include: { prices: true } },
    },
  },
  draftVersion: {
    include: {
      inputs: true,
      posterAsset: true,
      previewAsset: true,
      model: { include: { prices: true } },
    },
  },
} satisfies Prisma.TemplateInclude;

@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
    private readonly config: ConfigService,
    private readonly pricingSettings: PricingSettingsService,
    private readonly markupOverrides: MarkupOverridesService,
  ) {}

  async createTemplate(userId: string, dto: CreateTemplateInput): Promise<AdminTemplate> {
    this.assertInputDefaults(dto.inputs);
    const model = await this.prisma.model.findUnique({
      where: { id: dto.modelId },
      include: { prices: true },
    });
    if (!model || !model.isActive) {
      throw new NotFoundException(`Model ${dto.modelId} not found or inactive`);
    }

    await this.assertAssets(dto.previewAssetId, dto.posterAssetId);

    const slug = normalizeSlug(dto.slug || dto.name);
    if (isReservedSlug(slug)) {
      throw new BadRequestException(`Slug "${slug}" is reserved`);
    }
    await this.ensureSlugAvailable(slug);

    const published = dto.publishImmediately ?? false;
    const capabilities = model.capabilities as ModelCapabilities;
    this.assertPromptBindings(
      dto.promptTemplate,
      dto.inputs,
      capabilities,
    );
    this.assertVersionConfig({
      modelCapabilities: capabilities,
      aspectRatio: dto.aspectRatio,
      durationSeconds: dto.durationSeconds,
      resolution: dto.resolution,
      referenceVideoDurationSec: dto.referenceVideoDurationSec,
      hasReferenceVideo: Boolean(
        capabilities.sourceVideoField && dto.previewAssetId,
      ),
    });

    if (published) {
      this.assertPublishAssets(dto.previewAssetId, dto.posterAssetId);
      await this.assertAssets(
        dto.previewAssetId,
        dto.posterAssetId,
        capabilities,
      );
    }

    const state: TemplateVersionState = published ? "PUBLISHED" : "DRAFT";

    // Compute pricing for the template version
    const [platformSettings, modelMarkupOverride] = await Promise.all([
      this.pricingSettings.getCurrent(),
      this.markupOverrides.getForModel(model.id),
    ]);

    const prices = Array.isArray(model.prices) ? model.prices : [];
    const pricingContext = resolveTemplatePricingContext({
      capabilities,
      previewAssetId: dto.previewAssetId,
      referenceVideoDurationSec: dto.referenceVideoDurationSec,
    });

    const pricingSnapshot = resolvePricingSnapshot({
      modelId: dto.modelId,
      accessLevel: dto.accessLevel ?? "FREE",
      prices,
      platformSettings,
      modelMarkupOverride,
      now: new Date(),
      resolution: dto.resolution ?? undefined,
      audio: undefined,
      durationSeconds: dto.durationSeconds,
      creditCostOverride: undefined,
      hasReferenceVideo: pricingContext.hasReferenceVideo,
      referenceVideoSeconds: pricingContext.referenceVideoSeconds,
    });

    let templateId: string;
    try {
      const template = await this.prisma.$transaction(async (tx) => {
        const created = await tx.template.create({
          data: {
            slug,
            categoryId: dto.categoryId || null,
            status: published ? "PUBLISHED" : "DRAFT",
          },
        });

        const version = await tx.templateVersion.create({
          data: {
            templateId: created.id,
            versionNumber: 1,
            state,
            name: dto.name,
            description: dto.description,
            aspectRatio: dto.aspectRatio,
            durationSec: dto.durationSeconds,
            resolution: dto.resolution ?? "1080p",
            modelId: dto.modelId,
            promptTemplate: dto.promptTemplate,
            negativePrompt: dto.negativePrompt,
            referenceVideoDurationSec: dto.referenceVideoDurationSec ?? null,
            modelParams: {},
            creditTier: (dto.creditTier ?? "STANDARD") as CreditTierName,
            creditCostOverride: dto.creditCostOverride ?? null,
            accessLevel: dto.accessLevel ?? "FREE",
            previewAssetId: dto.previewAssetId,
            posterAssetId: dto.posterAssetId,
            estimatedProviderCostMicros: pricingSnapshot.providerCostMicros,
            customerCostMicros: pricingSnapshot.customerPriceMicros,
            creditCost: pricingSnapshot.creditsCharged,
            createdBy: userId,
            publishedAt: published ? new Date() : null,
          },
        });

        if (dto.inputs.length > 0) {
          await tx.templateInput.createMany({
            data: dto.inputs.map((input) => ({
              templateVersionId: version.id,
              key: input.key,
              type: input.type,
              label: input.label,
              helpText: input.helpText,
              required: input.required,
              sortOrder: input.sortOrder,
              config: input.config,
              mapsTo: input.mapsTo,
              slot: input.slot,
              promptHint: input.promptHint,
            })),
          });
        }

        await tx.template.update({
          where: { id: created.id },
          data: published
            ? { publishedVersionId: version.id }
            : { draftVersionId: version.id },
        });

        return created;
      });

      templateId = template.id;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw this.slugConflict(slug);
      }
      throw error;
    }

    await this.auditLogsService.log(
      userId,
      "template.create",
      "Template",
      templateId,
      undefined,
      { slug, modelId: dto.modelId },
    );

    return this.getTemplate(templateId);
  }

  async getAllTemplates({
    status,
    search,
    categoryId,
    limit = 20,
    cursor,
  }: {
    status?: TemplateStatus;
    search?: string;
    categoryId?: string;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedAdminTemplates> {
    const where = this.buildTemplateWhere({ status, search, categoryId });

    const [templates, statusGroups] = await Promise.all([
      this.prisma.template.findMany({
        where,
        include: templateListInclude,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      }),
      this.prisma.template.groupBy({
        by: ["status"],
        _count: { _all: true },
      }),
    ]);

    const page = toCursorPage(templates, limit);
    const counts: Partial<Record<TemplateStatus, number>> = {};
    for (const group of statusGroups) {
      counts[group.status] = group._count._all;
    }

    return {
      items: page.items.map((template) => this.toAdminTemplate(template)),
      nextCursor: page.nextCursor,
      counts,
    };
  }

  async getAllPublishedTemplates({
    search,
    categoryId,
    limit = 20,
    cursor,
  }: {
    search?: string;
    categoryId?: string;
    limit?: number;
    cursor?: string;
  }): Promise<PaginatedResponse<AdminTemplate>> {
    const where = this.buildTemplateWhere({
      search,
      categoryId,
      publishedOnly: true,
    });

    const templates = await this.prisma.template.findMany({
      where,
      include: templateListInclude,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const page = toCursorPage(templates, limit);
    return {
      items: page.items.map((template) => this.toAdminTemplate(template)),
      nextCursor: page.nextCursor,
    };
  }

  async getPublishedCategories(): Promise<Category[]> {
    return this.prisma.category.findMany({
      where: {
        templates: {
          some: {
            status: "PUBLISHED",
            publishedVersionId: { not: null },
          },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: {
  id: true,
  slug: true,
  name: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
},
    });
  }

  async getTemplateBySlug(slug: string): Promise<AdminTemplate> {
    const template = await this.prisma.template.findUnique({
      where: { slug },
      include: {
        category: true,
        publishedVersion: {
          include: { inputs: true, posterAsset: true, previewAsset: true, model: { include: { prices: true } } },
        },
        draftVersion: {
          include: { inputs: true, posterAsset: true, previewAsset: true, model: { include: { prices: true } } },
        },
        versions: {
          include: { inputs: true, posterAsset: true, previewAsset: true, model: { include: { prices: true } } },
        },
      },
    });

    if (!template) {
      throw new NotFoundException(`Template ${slug} not found`);
    }

    if (template.status !== "PUBLISHED" || !template.publishedVersionId) {
      throw new NotFoundException(`Template ${slug} is not published`);
    }

    return this.toAdminTemplate(template);
  }

  async getTemplate(id: string): Promise<AdminTemplate> {
    const template = await this.prisma.template.findUnique({
      where: { id },
      include: {
        category: true,
        publishedVersion: {
          include: { inputs: true, posterAsset: true, previewAsset: true, model: { include: { prices: true } } },
        },
        draftVersion: {
          include: { inputs: true, posterAsset: true, previewAsset: true, model: { include: { prices: true } } },
        },
        versions: {
          include: { inputs: true, posterAsset: true, previewAsset: true, model: { include: { prices: true } } },
        },
      },
    });
    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }
    return this.toAdminTemplate(template);
  }

  async updateTemplate(id: string, dto: UpdateTemplateInput): Promise<AdminTemplate> {
    const template = await this.prisma.template.findUnique({
      where: { id },
      include: { draftVersion: { include: { inputs: true } } },
    });
    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }

    if (template.status === "PUBLISHED" && !template.draftVersionId) {
      throw new BadRequestException(
        "Cannot update a published template directly. Create a new version instead.",
      );
    }

    let slug: string | undefined;
    if (dto.slug !== undefined) {
      slug = normalizeSlug(dto.slug);
      if (isReservedSlug(slug)) {
        throw new BadRequestException(`Slug "${slug}" is reserved`);
      }
      await this.ensureSlugAvailable(slug, id);
    }

    await this.assertAssets(dto.previewAssetId, dto.posterAssetId);

    const effectiveModelId = dto.modelId ?? template.draftVersion?.modelId;
    const model = effectiveModelId
      ? await this.prisma.model.findUnique({ where: { id: effectiveModelId } })
      : null;
    if (!model || !model.isActive) {
      throw new BadRequestException(
        `Model ${effectiveModelId ?? "(missing)"} not found or inactive`,
      );
    }

    const capabilities = model.capabilities as ModelCapabilities;
    this.assertInputDefaults(
      dto.inputs ?? template.draftVersion?.inputs ?? [],
    );
    const effectivePrompt =
      dto.promptTemplate ?? template.draftVersion?.promptTemplate ?? "";
    const effectiveInputs: PromptBindingInput[] = (
      dto.inputs ??
      template.draftVersion?.inputs ??
      []
    ).map((input) => ({
      key: input.key,
      type: input.type,
      mapsTo: input.mapsTo,
      slot: input.slot,
    }));
    this.assertPromptBindings(effectivePrompt, effectiveInputs, capabilities);
    const effectivePreviewAssetId =
      dto.previewAssetId ?? template.draftVersion?.previewAssetId;
    this.assertVersionConfig({
      modelCapabilities: capabilities,
      aspectRatio: dto.aspectRatio ?? template.draftVersion?.aspectRatio,
      durationSeconds: dto.durationSeconds ?? template.draftVersion?.durationSec,
      resolution: dto.resolution ?? template.draftVersion?.resolution,
      referenceVideoDurationSec:
        dto.referenceVideoDurationSec ??
        template.draftVersion?.referenceVideoDurationSec,
      hasReferenceVideo: Boolean(
        capabilities.sourceVideoField && effectivePreviewAssetId,
      ),
    });
    if (effectivePreviewAssetId) {
      await this.assertAssets(effectivePreviewAssetId, undefined, capabilities);
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.template.update({
          where: { id },
          data: {
            ...(slug !== undefined ? { slug } : {}),
            ...(dto.categoryId !== undefined
              ? { categoryId: dto.categoryId || null }
              : {}),
          },
        });

        if (template.draftVersionId) {
          await tx.templateVersion.update({
            where: { id: template.draftVersionId },
            data: {
              ...(dto.name !== undefined ? { name: dto.name } : {}),
              ...(dto.description !== undefined
                ? { description: dto.description }
                : {}),
              ...(dto.modelId !== undefined ? { modelId: dto.modelId } : {}),
              ...(dto.aspectRatio !== undefined
                ? { aspectRatio: dto.aspectRatio }
                : {}),
              ...(dto.durationSeconds !== undefined
                ? { durationSec: dto.durationSeconds }
                : {}),
              ...(dto.resolution !== undefined
                ? { resolution: dto.resolution }
                : {}),
              ...(dto.promptTemplate !== undefined
                ? { promptTemplate: dto.promptTemplate }
                : {}),
              ...(dto.negativePrompt !== undefined
                ? { negativePrompt: dto.negativePrompt }
                : {}),
              ...(dto.creditTier !== undefined
                ? { creditTier: dto.creditTier as CreditTierName }
                : {}),
              ...(dto.creditCostOverride !== undefined
                ? { creditCostOverride: dto.creditCostOverride }
                : {}),
              ...(dto.accessLevel !== undefined
                ? { accessLevel: dto.accessLevel }
                : {}),
              ...(dto.previewAssetId !== undefined
                ? { previewAssetId: dto.previewAssetId || null }
                : {}),
              ...(dto.posterAssetId !== undefined
                ? { posterAssetId: dto.posterAssetId || null }
                : {}),
              ...(dto.referenceVideoDurationSec !== undefined
                ? { referenceVideoDurationSec: dto.referenceVideoDurationSec }
                : {}),
            },
          });

          if (dto.inputs !== undefined) {
            await tx.templateInput.deleteMany({
              where: { templateVersionId: template.draftVersionId },
            });
            if (dto.inputs.length > 0) {
              await tx.templateInput.createMany({
                data: dto.inputs.map((input) => ({
                  templateVersionId: template.draftVersionId!,
                  key: input.key,
                  type: input.type,
                  label: input.label,
                  helpText: input.helpText,
                  required: input.required,
                  sortOrder: input.sortOrder,
                  config: input.config,
                  mapsTo: input.mapsTo,
                  slot: input.slot,
                  promptHint: input.promptHint,
                })),
              });
            }
          }
        }
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw this.slugConflict(slug ?? "");
      }
      throw error;
    }

    return this.getTemplate(id);
  }

  async deleteTemplate(id: string): Promise<void> {
    const template = await this.prisma.template.findUnique({
      where: { id },
      include: { versions: true },
    });
    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }

    if (template.publishedVersionId) {
      throw new BadRequestException(
        "Cannot delete a published template. Archive it instead.",
      );
    }
    if (template.versions.some((v) => v.state === "PUBLISHED")) {
      throw new BadRequestException(
        "Cannot delete a template with published versions. Archive it instead.",
      );
    }

    await this.prisma.template.delete({ where: { id } });
  }

  async publishTemplate(id: string, _dto?: PublishTemplateInput): Promise<AdminTemplate> {
    const template = await this.prisma.template.findUnique({
      where: { id },
      include: { versions: true },
    });
    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }

    const draftVersion =
      template.draftVersionId
        ? template.versions.find((v) => v.id === template.draftVersionId)
        : template.versions.find((v) => v.state === "DRAFT");
    if (!draftVersion) {
      throw new BadRequestException("No draft version to publish");
    }

    await this.validatePublish(template.id, draftVersion.id);

    // Recompute pricing for the draft version being published
    const [platformSettings, modelMarkupOverride] = await Promise.all([
      this.pricingSettings.getCurrent(),
      this.markupOverrides.getForModel(draftVersion.modelId),
    ]);

    const draftVersionWithPrices = await this.prisma.model.findUnique({
      where: { id: draftVersion.modelId },
      include: { prices: true },
    });
    const prices = Array.isArray(draftVersionWithPrices?.prices)
      ? draftVersionWithPrices.prices
      : [];
    const pricingContext = resolveTemplatePricingContext({
      capabilities: draftVersionWithPrices?.capabilities as ModelCapabilities,
      previewAssetId: draftVersion.previewAssetId,
      referenceVideoDurationSec: draftVersion.referenceVideoDurationSec,
      modelParams: draftVersion.modelParams,
    });

    const pricingSnapshot = resolvePricingSnapshot({
      modelId: draftVersion.modelId,
      accessLevel: draftVersion.accessLevel,
      prices,
      platformSettings,
      modelMarkupOverride,
      now: new Date(),
      resolution: draftVersion.resolution ?? undefined,
      audio: undefined,
      durationSeconds: draftVersion.durationSec,
      creditCostOverride: undefined,
      hasReferenceVideo: pricingContext.hasReferenceVideo,
      referenceVideoSeconds: pricingContext.referenceVideoSeconds,
    });

    await this.prisma.$transaction(async (tx) => {
      // Archive any previously published version so published versions stay immutable
      if (template.publishedVersionId) {
        await tx.templateVersion.update({
          where: { id: template.publishedVersionId },
          data: { state: "ARCHIVED", publishedAt: new Date() },
        });
      }

      await tx.templateVersion.update({
        where: { id: draftVersion.id },
        data: {
          state: "PUBLISHED",
          publishedAt: new Date(),
          estimatedProviderCostMicros: pricingSnapshot.providerCostMicros,
          customerCostMicros: pricingSnapshot.customerPriceMicros,
          creditCost: pricingSnapshot.creditsCharged,
        },
      });

      await tx.template.update({
        where: { id },
        data: {
          status: "PUBLISHED",
          publishedVersionId: draftVersion.id,
          draftVersionId: null,
        },
      });
    });

    return this.getTemplate(id);
  }

  async unpublishTemplate(id: string): Promise<AdminTemplate> {
    const template = await this.prisma.template.findUnique({
      where: { id },
    });
    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }

    if (template.status !== "PUBLISHED") {
      throw new BadRequestException("Template is not published");
    }

    await this.prisma.template.update({
      where: { id },
      data: {
        status: "DRAFT",
        publishedVersionId: null,
      },
    });

    return this.getTemplate(id);
  }

  async createNewVersion(id: string, createdBy: string): Promise<AdminTemplate> {
    const template = await this.prisma.template.findUnique({
      where: { id },
      include: {
        category: true,
        publishedVersion: { include: { inputs: true } },
      },
    });

    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }

    if (!template.publishedVersionId || !template.publishedVersion) {
      throw new BadRequestException(
        `Template ${id} has no published version to clone`,
      );
    }

    if (template.draftVersionId) {
      throw new BadRequestException(
        `Template ${id} already has a draft version. Publish or discard it first.`,
      );
    }

    const source = template.publishedVersion;

    const model = await this.prisma.model.findUnique({
      where: { id: source.modelId },
    });
    if (!model || !model.isActive) {
      throw new BadRequestException(
        `Model ${source.modelId} not found or inactive`,
      );
    }

    const maxVersion = await this.prisma.templateVersion.aggregate({
      where: { templateId: id },
      _max: { versionNumber: true },
    });
    const versionNumber = (maxVersion._max.versionNumber ?? 0) + 1;

    const version = await this.prisma.$transaction(async (tx) => {
      const created = await tx.templateVersion.create({
        data: {
          templateId: id,
          versionNumber,
          state: "DRAFT",
          name: source.name,
          description: source.description,
          aspectRatio: source.aspectRatio,
          durationSec: source.durationSec,
          referenceVideoDurationSec: source.referenceVideoDurationSec,
          resolution: source.resolution,
          modelId: source.modelId,
          promptTemplate: source.promptTemplate,
          negativePrompt: source.negativePrompt,
          modelParams: source.modelParams ?? Prisma.DbNull,
          creditTier: source.creditTier,
          creditCostOverride: source.creditCostOverride,
          accessLevel: source.accessLevel,
          previewAssetId: source.previewAssetId,
          posterAssetId: source.posterAssetId,
          estimatedProviderCostMicros: source.estimatedProviderCostMicros,
          createdBy,
          publishedAt: null,
        },
        include: { inputs: true },
      });

      if (source.inputs.length > 0) {
        await tx.templateInput.createMany({
          data: source.inputs.map((input) => ({
            templateVersionId: created.id,
            key: input.key,
            type: input.type,
            label: input.label,
            helpText: input.helpText,
            required: input.required,
            sortOrder: input.sortOrder,
            config: input.config ?? Prisma.DbNull,
            mapsTo: input.mapsTo,
            slot: input.slot,
            promptHint: input.promptHint,
          })),
        });
      }

      await tx.template.update({
        where: { id },
        data: { draftVersionId: created.id },
      });

      return created;
    });

    await this.auditLogsService.log(
      createdBy,
      "template.version.create",
      "Template",
      id,
      undefined,
      { sourceVersionId: source.id, newVersionId: version.id, versionNumber },
    );

    return this.getTemplate(id);
  }

  async validatePublish(templateId: string, versionId?: string): Promise<void> {
    const template = await this.prisma.template.findUnique({
      where: { id: templateId },
      include: {
        draftVersion: { include: { inputs: true } },
        versions: { include: { inputs: true } },
      },
    });
    if (!template) {
      throw new NotFoundException(`Template ${templateId} not found`);
    }

    const version =
      (versionId ? template.versions.find((v) => v.id === versionId) : undefined) ??
      template.draftVersion ??
      template.versions.find((v) => v.state === "DRAFT");
    if (!version) {
      throw new BadRequestException("No draft version to publish");
    }

    const model = await this.prisma.model.findUnique({
      where: { id: version.modelId },
    });
    if (!model || !model.isActive) {
      throw new BadRequestException(
        `Model ${version.modelId} not found or inactive`,
      );
    }

    const capabilities = model.capabilities as ModelCapabilities;
    this.assertInputDefaults(version.inputs);
    this.assertPromptBindings(version.promptTemplate, version.inputs, capabilities);
    this.assertVersionConfig({
      modelCapabilities: capabilities,
      aspectRatio: version.aspectRatio,
      durationSeconds: version.durationSec,
      resolution: version.resolution,
      referenceVideoDurationSec: version.referenceVideoDurationSec,
      hasReferenceVideo: Boolean(
        capabilities.sourceVideoField && version.previewAssetId,
      ),
    });
    this.assertPublishAssets(version.previewAssetId, version.posterAssetId);
    await this.assertAssets(
      version.previewAssetId,
      version.posterAssetId,
      capabilities,
    );
  }

  private assertInputDefaults(
    inputs: Array<{
      key: string;
      type?: string | null;
      mapsTo?: string | null;
      config?: unknown;
    }>,
  ) {
    const issues = inputs
      .map((input) => {
        const message = validateInputDefaultValue(input);
        return message ? { key: input.key, message } : null;
      })
      .filter(
        (issue): issue is { key: string; message: string } => issue !== null,
      );

    if (issues.length > 0) {
      throw new BadRequestException({
        message: issues
          .map((issue) => `Input "${issue.key}": ${issue.message}`)
          .join(" "),
        issues: issues.map((issue) => ({
          path: `inputs.${issue.key}.config.defaultValue`,
          message: issue.message,
        })),
      });
    }
  }

  private assertPromptBindings(
    promptTemplate: string,
    inputs: PromptBindingInput[],
    capabilities: ModelCapabilities,
  ) {
    const { issues } = validateTemplateBindings(
      promptTemplate,
      inputs,
      capabilities,
    );
    if (issues.length > 0) {
      throw new BadRequestException({
        message: issues
          .slice(0, 3)
          .map((issue) => issue.message)
          .join(" "),
        issues: issues.map((issue) => ({
          path: issue.key ? `inputs.${issue.key}` : "promptTemplate",
          message: issue.message,
          code: issue.code,
        })),
      });
    }
  }

  private assertVersionConfig({
    modelCapabilities,
    aspectRatio,
    durationSeconds,
    resolution,
    referenceVideoDurationSec,
    hasReferenceVideo,
  }: {
    modelCapabilities: ModelCapabilities;
    aspectRatio?: string;
    durationSeconds?: number;
    resolution?: string;
    referenceVideoDurationSec?: number | null;
    hasReferenceVideo?: boolean;
  }) {
    const aspectRatios = modelCapabilities.aspectRatios ?? [];
    if (aspectRatio && aspectRatios.length > 0 && !aspectRatios.includes(aspectRatio)) {
      throw new BadRequestException(
        `Aspect ratio ${aspectRatio} is not supported by this model`,
      );
    }

    const durations = (modelCapabilities.durations ?? []).filter(
      (value): value is number => typeof value === "number",
    );
    if (
      durationSeconds !== undefined &&
      durations.length > 0 &&
      !durations.includes(durationSeconds)
    ) {
      throw new BadRequestException(
        `Duration ${durationSeconds}s is not supported by this model`,
      );
    }

    const resolutions = modelCapabilities.resolutions ?? [];
    if (
      resolution &&
      resolutions.length > 0 &&
      !resolutions.includes(resolution)
    ) {
      throw new BadRequestException(
        `Resolution ${resolution} is not supported by this model`,
      );
    }

    if (hasReferenceVideo && referenceVideoDurationSec !== undefined) {
      const limits = resolveReferenceVideoLimits(modelCapabilities);
      const issue = validateReferenceVideoMetadata(limits, {
        durationSec: referenceVideoDurationSec,
      })[0];
      if (issue) {
        throw new BadRequestException({
          message: issue.message,
          issues: [issue],
        });
      }
    }
  }

  private assertPublishAssets(
    previewAssetId?: string | null,
    posterAssetId?: string | null,
  ) {
    if (!previewAssetId) {
      throw new BadRequestException(
        "A preview video is required before publishing",
      );
    }
    if (!posterAssetId) {
      throw new BadRequestException("A poster image is required before publishing");
    }
  }

  private async assertAssets(
    previewAssetId?: string | null,
    posterAssetId?: string | null,
    capabilities?: ModelCapabilities,
  ) {
    if (previewAssetId) {
      const preview = await this.prisma.asset.findUnique({
        where: { id: previewAssetId },
      });
      if (!preview || preview.kind !== "PREVIEW" || preview.bucket !== "PUBLIC") {
        throw new BadRequestException("Invalid preview asset");
      }
      if (capabilities?.sourceVideoField) {
        const limits = resolveReferenceVideoLimits(capabilities);
        const issue = validateReferenceVideoMetadata(limits, {
          size: preview.size,
          mimeType: preview.mimeType,
          format: referenceVideoFormatFromMimeType(preview.mimeType),
        })[0];
        if (issue) {
          throw new BadRequestException({
            message: issue.message,
            issues: [issue],
          });
        }
      }
    }
    if (posterAssetId) {
      const poster = await this.prisma.asset.findUnique({
        where: { id: posterAssetId },
      });
      if (!poster || poster.kind !== "POSTER" || poster.bucket !== "PUBLIC") {
        throw new BadRequestException("Invalid poster asset");
      }
    }
  }

  private async ensureSlugAvailable(slug: string, excludeId?: string) {
    const existing = await this.prisma.template.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (existing && existing.id !== excludeId) {
      throw this.slugConflict(slug);
    }
  }

  private slugConflict(slug: string) {
    const suggestion = suggestSlug(slug);
    return new ConflictException({
      message: `Slug "${slug}" is already in use. Try "${suggestion}".`,
      suggestion,
    });
  }

  private buildTemplateWhere({
    status,
    search,
    categoryId,
    publishedOnly = false,
  }: {
    status?: TemplateStatus;
    search?: string;
    categoryId?: string;
    publishedOnly?: boolean;
  }): Prisma.TemplateWhereInput {
    const query = search?.trim();

    return {
      ...(publishedOnly
        ? { status: "PUBLISHED" as const, publishedVersionId: { not: null } }
        : {}),
      ...(status ? { status } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(query
        ? {
            OR: [
              { slug: { contains: query, mode: "insensitive" } },
              {
                publishedVersion: {
                  is: { name: { contains: query, mode: "insensitive" } },
                },
              },
              {
                draftVersion: {
                  is: { name: { contains: query, mode: "insensitive" } },
                },
              },
            ],
          }
        : {}),
    };
  }

  private toAdminTemplate(template: any): AdminTemplate {
    const activeVersion =
      template.publishedVersion ??
      template.draftVersion ??
      template.versions?.[0] ??
      null;

    return {
      id: template.id,
      slug: template.slug,
      categoryId: template.categoryId,
      category: template.category
        ? {
            id: template.category.id,
            slug: template.category.slug,
            name: template.category.name,
          }
        : null,
      status: template.status,
      featured: template.featured,
      publishedVersionId: template.publishedVersionId,
      draftVersionId: template.draftVersionId,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
      activeVersion: activeVersion ? this.toAdminVersion(activeVersion) : null,
      draftVersion: template.draftVersion
        ? this.toAdminVersion(template.draftVersion)
        : null,
      versions: Array.isArray(template.versions)
        ? template.versions.map((version: any) => this.toAdminVersion(version))
        : undefined,
      accessLevel: template.accessLevel,
      estimatedProviderCostMicros: template.estimatedProviderCostMicros,
      creditCost: template.creditCost,
      customerCostMicros: template.customerCostMicros
    };
  }

  private toAdminVersion(version: any): AdminTemplateVersion {
    const inputs = Array.isArray(version.inputs)
      ? version.inputs.map((input: any) => ({
          id: input.id,
          key: input.key,
          type: input.type,
          label: input.label,
          helpText: input.helpText,
          required: input.required,
          sortOrder: input.sortOrder,
          config: input.config,
          mapsTo: input.mapsTo,
          slot: input.slot,
          promptHint: input.promptHint,
        }))
      : [];

    return {
      id: version.id,
      templateId: version.templateId,
      versionNumber: version.versionNumber,
      name: version.name,
      description: version.description,
      previewAssetId: version.previewAssetId,
      posterAssetId: version.posterAssetId,
      posterUrl: version.posterAsset
        ? this.publicUrlForKey(version.posterAsset.storageKey)
        : null,
      previewUrl: version.previewAsset
        ? this.publicUrlForKey(version.previewAsset.storageKey)
        : null,
      modelId: version.modelId,
      providerKey: version.model?.providerKey,
      capabilities: version.model?.capabilities ?? null,
      mode: version.model?.capabilities?.mode,
      aspectRatio: version.aspectRatio,
      durationSeconds: version.durationSec,
      durationSec: version.durationSec,
      resolution: version.resolution,
      creditCost: version.creditCost,
      customerCostMicros: version.customerCostMicros ?? 0,
      creditTier: version.creditTier,
      creditCostOverride: version.creditCostOverride,
      accessLevel: version.accessLevel,
      promptTemplate: version.promptTemplate,
      negativePrompt: version.negativePrompt,
      modelParams: version.modelParams,
      referenceVideoDurationSec: referenceVideoSecondsFromVersion({
        referenceVideoDurationSec: version.referenceVideoDurationSec,
        modelParams: version.modelParams,
      }),
      settingsJson: {
        category: version.categoryId,
      },
      inputSchemaJson: inputs,
      inputs,
      state: version.state,
      status: version.state,
      publishedAt: version.publishedAt,
      createdAt: version.createdAt,
      updatedAt: version.updatedAt,
      estimatedProviderCostMicros: version.estimatedProviderCostMicros,
    };
  }

  private publicUrlForKey(key: string): string {
    const publicBaseUrl = this.config.get<string>("R2_PUBLIC_URL");
    if (!publicBaseUrl) return "";
    return `${publicBaseUrl.replace(/\/+$/, "")}/${key
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;
  }
}
