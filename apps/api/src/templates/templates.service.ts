import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type {
  AdminTemplate,
  AdminTemplateVersion,
  CreateTemplateInput,
  CreditTierName,
  PublishTemplateInput,
  TemplateVersionState,
  UpdateTemplateInput,
} from "@repo/shared";

const MAPS_TO: Record<string, "PROMPT_TEXT" | "REFERENCE_IMAGE" | "START_FRAME" | "END_FRAME" | "MODEL_PARAM"> = {
  prompt_text: "PROMPT_TEXT",
  reference_image: "REFERENCE_IMAGE",
  start_frame: "START_FRAME",
  end_frame: "END_FRAME",
  model_param: "MODEL_PARAM",
};

@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async createTemplate(userId: string, dto: CreateTemplateInput): Promise<AdminTemplate> {
    const model = await this.prisma.model.findUnique({
      where: { id: dto.modelId },
    });
    if (!model || !model.isActive) {
      throw new NotFoundException(`Model ${dto.modelId} not found or inactive`);
    }

    if (dto.previewAssetId) {
      const preview = await this.prisma.asset.findUnique({
        where: { id: dto.previewAssetId },
      });
      if (!preview || preview.kind !== "PREVIEW" || preview.bucket !== "PUBLIC") {
        throw new BadRequestException("Invalid preview asset");
      }
    }
    if (dto.posterAssetId) {
      const poster = await this.prisma.asset.findUnique({
        where: { id: dto.posterAssetId },
      });
      if (!poster || poster.kind !== "POSTER" || poster.bucket !== "PUBLIC") {
        throw new BadRequestException("Invalid poster asset");
      }
    }

    const published = dto.publishImmediately;
    const state: TemplateVersionState = published ? "PUBLISHED" : "DRAFT";

    const template = await this.prisma.template.create({
      data: {
        slug: dto.slug,
        categoryId: dto.categoryId,
        status: published ? "PUBLISHED" : "DRAFT",
      },
    });

    const version = await this.prisma.templateVersion.create({
      data: {
        templateId: template.id,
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
        modelParams: {},
        creditTier: dto.creditTier as CreditTierName,
        creditCostOverride: dto.creditCostOverride ?? dto.creditCost ?? null,
        accessLevel: dto.accessLevel ?? "FREE",
        previewAssetId: dto.previewAssetId,
        posterAssetId: dto.posterAssetId,
        estimatedProviderCostMicros: dto.estimatedProviderCostMicros ?? 0,
        createdBy: dto.createdBy ?? userId,
        publishedAt: published ? new Date() : null,
      },
    });

    for (const input of dto.inputs ?? []) {
      await this.prisma.templateInput.create({
        data: {
          templateVersionId: version.id,
          key: input.key,
          type: input.type,
          label: input.label,
          helpText: input.helpText,
          required: input.required,
          sortOrder: input.sortOrder,
          config: input.config,
          mapsTo: MAPS_TO[input.mapsTo] ?? "PROMPT_TEXT",
          slot: input.slot,
          promptHint: input.promptHint,
        },
      });
    }

    if (published) {
      await this.prisma.template.update({
        where: { id: template.id },
        data: { publishedVersionId: version.id },
      });
    } else {
      await this.prisma.template.update({
        where: { id: template.id },
        data: { draftVersionId: version.id },
      });
    }

    return this.getTemplate(template.id);
  }

  async getAllTemplates(): Promise<AdminTemplate[]> {
    const templates = await this.prisma.template.findMany({
      include: {
        publishedVersion: { include: { inputs: true } },
        draftVersion: { include: { inputs: true } },
        versions: { include: { inputs: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return templates.map((template) => this.toAdminTemplate(template));
  }

  async getTemplate(id: string): Promise<AdminTemplate> {
    const template = await this.prisma.template.findUnique({
      where: { id },
      include: {
        publishedVersion: { include: { inputs: true } },
        draftVersion: { include: { inputs: true } },
        versions: { include: { inputs: true } },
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
      include: { draftVersion: true },
    });
    if (!template) {
      throw new NotFoundException(`Template ${id} not found`);
    }

    if (template.status === "PUBLISHED") {
      throw new BadRequestException("Cannot update a published template directly. Create a new version instead.");
    }

    await this.prisma.template.update({
      where: { id },
      data: {
        ...(dto.slug !== undefined ? { slug: dto.slug } : {}),
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
      },
    });

    if (template.draftVersionId) {
      await this.prisma.templateVersion.update({
        where: { id: template.draftVersionId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
          ...(dto.modelId !== undefined ? { modelId: dto.modelId } : {}),
          ...(dto.aspectRatio !== undefined ? { aspectRatio: dto.aspectRatio } : {}),
          ...(dto.durationSeconds !== undefined ? { durationSec: dto.durationSeconds } : {}),
          ...(dto.resolution !== undefined ? { resolution: dto.resolution } : {}),
          ...(dto.promptTemplate !== undefined ? { promptTemplate: dto.promptTemplate } : {}),
          ...(dto.negativePrompt !== undefined ? { negativePrompt: dto.negativePrompt } : {}),
          ...(dto.creditTier !== undefined ? { creditTier: dto.creditTier as CreditTierName } : {}),
          ...(dto.creditCostOverride !== undefined ? { creditCostOverride: dto.creditCostOverride } : {}),
          ...(dto.accessLevel !== undefined ? { accessLevel: dto.accessLevel } : {}),
          ...(dto.previewAssetId !== undefined ? { previewAssetId: dto.previewAssetId } : {}),
          ...(dto.posterAssetId !== undefined ? { posterAssetId: dto.posterAssetId } : {}),
        },
      });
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
      throw new BadRequestException("Cannot delete a published template. Archive it instead.");
    }
    if (template.versions.some((v) => v.state === "PUBLISHED")) {
      throw new BadRequestException("Cannot delete a template with published versions. Archive it instead.");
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

    if (template.status === "PUBLISHED") {
      throw new BadRequestException("Template is already published");
    }

    const draftVersion = template.draftVersionId
      ? template.versions.find((v) => v.id === template.draftVersionId)
      : template.versions.find((v) => v.state === "DRAFT");
    if (!draftVersion) {
      throw new BadRequestException("No draft version to publish");
    }

    await this.validatePublish(template.id, draftVersion.id);

    await this.prisma.$transaction(async (tx) => {
      await tx.templateVersion.update({
        where: { id: draftVersion.id },
        data: { state: "PUBLISHED", publishedAt: new Date() },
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

    const { promptTemplate, inputs } = version;

    const placeholderRegex = /\{\{([\w_]+)\}\}/g;
    const placeholders = [...promptTemplate.matchAll(placeholderRegex)].map((m) => m[1]);
    const inputKeys = new Set(inputs.map((i) => i.key));
    for (const key of placeholders) {
      if (!inputKeys.has(key)) {
        throw new BadRequestException(`Placeholder ${key} has no corresponding input`);
      }
    }

    const keyRegex = /^[a-z][a-z0-9_]{0,31}$/;
    const keys = new Set<string>();
    for (const input of inputs) {
      if (!promptTemplate.includes(`{{${input.key}}}`)) {
        throw new BadRequestException(`Input ${input.key} is not used in the prompt template`);
      }
      if (!keyRegex.test(input.key)) {
        throw new BadRequestException(`Invalid key: ${input.key}`);
      }
      if (keys.has(input.key)) {
        throw new BadRequestException(`Duplicate key: ${input.key}`);
      }
      keys.add(input.key);
    }

    const model = await this.prisma.model.findUnique({
      where: { id: version.modelId },
    });
    if (!model || !model.isActive) {
      throw new BadRequestException(`Model ${version.modelId} not found or inactive`);
    }

    const capabilities = (model.capabilities as any) ?? {};
    const supportedAspectRatios: string[] = capabilities.aspectRatios ?? [];
    if (supportedAspectRatios.length > 0 && !supportedAspectRatios.includes(version.aspectRatio)) {
      throw new BadRequestException(`Aspect ratio ${version.aspectRatio} not supported by model`);
    }

    if (version.previewAssetId) {
      const asset = await this.prisma.asset.findUnique({
        where: { id: version.previewAssetId },
      });
      if (!asset || asset.kind !== "PREVIEW") {
        throw new BadRequestException("Invalid preview asset");
      }
    }
    if (version.posterAssetId) {
      const asset = await this.prisma.asset.findUnique({
        where: { id: version.posterAssetId },
      });
      if (!asset || asset.kind !== "POSTER") {
        throw new BadRequestException("Invalid poster asset");
      }
    }

    for (const input of inputs) {
      if (input.type === "SELECT") {
        const options = (input.config as any)?.options ?? [];
        if (options.length > 20) {
          throw new BadRequestException(`Input ${input.key} has too many options (max 20)`);
        }
      }
    }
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
      status: template.status,
      featured: template.featured,
      publishedVersionId: template.publishedVersionId,
      draftVersionId: template.draftVersionId,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
      activeVersion: activeVersion ? this.toAdminVersion(activeVersion) : null,
      draftVersion: template.draftVersion ? this.toAdminVersion(template.draftVersion) : null,
      versions: Array.isArray(template.versions)
        ? template.versions.map((version: any) => this.toAdminVersion(version))
        : undefined,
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
      modelId: version.modelId,
      aspectRatio: version.aspectRatio,
      durationSeconds: version.durationSec,
      durationSec: version.durationSec,
      resolution: version.resolution,
      creditCost: version.creditCostOverride ?? 0,
      creditTier: version.creditTier,
      creditCostOverride: version.creditCostOverride,
      accessLevel: version.accessLevel,
      promptTemplate: version.promptTemplate,
      negativePrompt: version.negativePrompt,
      modelParams: version.modelParams,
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
    };
  }
}
