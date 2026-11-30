import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Request,
  UseGuards
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import {
  createTemplateSchema,
  publishTemplateSchema,
  pricingPreviewRequestSchema,
  updateTemplateSchema,
  type CreateTemplateInput,
  type PricingPreviewRequest,
  type PublishTemplateInput,
  type TemplateStatus,
  type UpdateTemplateInput,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { parsePagination } from "../common/pagination.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { MarkupOverridesService } from "../markup-overrides/markup-overrides.service.js";
import { PricingSettingsService } from "../pricing-settings/pricing-settings.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { TemplatesService } from "./templates.service.js";
import { resolvePricingSnapshot } from "@repo/shared";

const templateStatuses = new Set<TemplateStatus>([
  "DRAFT",
  "TESTING",
  "PUBLISHED",
  "ARCHIVED",
]);

function parseTemplateStatus(value?: string): TemplateStatus | undefined {
  if (!value || value === "ALL") {
    return undefined;
  }

  if (!templateStatuses.has(value as TemplateStatus)) {
    throw new BadRequestException(`Invalid template status "${value}"`);
  }

  return value as TemplateStatus;
}

@Controller("admin/templates")
@UseGuards(AuthGuard, PermissionsGuard)
export class TemplatesController {
  constructor(
    private readonly templatesService: TemplatesService,
    private readonly pricingSettings: PricingSettingsService,
    private readonly markupOverrides: MarkupOverridesService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({ summary: "List all templates" })
  @Permissions("templates:read")
  async getAll(
    @Query("status") status?: string,
    @Query("search") search?: string,
    @Query("categoryId") categoryId?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    const pagination = parsePagination(limit, cursor, 20);
    return this.templatesService.getAllTemplates({
      status: parseTemplateStatus(status),
      search,
      categoryId,
      ...pagination,
    });
  }

  @Get(":id")
  @ApiOperation({ summary: "Get template by ID" })
  @Permissions("templates:read")
  async getTemplate(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.templatesService.getTemplate(id);
  }

  @Post()
  @ApiOperation({ summary: "Create template" })
  @Permissions("templates:create")
  async create(
    @Request() req: { profile: { id: string } },
    @Body(new ZodValidationPipe(createTemplateSchema)) dto: CreateTemplateInput,
  ) {
    return this.templatesService.createTemplate(req.profile.id, dto);
  }

  @Put(":id")
  @ApiOperation({ summary: "Update template (draft only)" })
  @Permissions("templates:update")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateTemplateSchema)) dto: UpdateTemplateInput,
  ) {
    return this.templatesService.updateTemplate(id, dto);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete template (drafts only)" })
  @Permissions("templates:delete")
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    await this.templatesService.deleteTemplate(id);
    return { message: "Template deleted" };
  }

  @Post(":id/publish")
  @ApiOperation({ summary: "Publish template" })
  @Permissions("templates:publish")
  async publish(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(publishTemplateSchema)) dto: PublishTemplateInput,
  ) {
    return this.templatesService.publishTemplate(id, dto);
  }

  @Post(":id/unpublish")
  @ApiOperation({ summary: "Unpublish template" })
  @Permissions("templates:unpublish")
  async unpublish(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.templatesService.unpublishTemplate(id);
  }

  @Post(":id/versions")
  @ApiOperation({
    summary: "Create a new draft version cloned from the published version",
  })
  @Permissions("templates:update")
  async createVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req: { profile: { id: string } },
  ) {
    return this.templatesService.createNewVersion(id, req.profile.id);
  }

  @Post("pricing-preview")
  @ApiOperation({ summary: "Preview pricing for a template generation" })
  @Permissions("templates:read")
  async pricingPreview(
    @Body(new ZodValidationPipe(pricingPreviewRequestSchema)) dto: PricingPreviewRequest,
  ) {
    const { modelId, accessLevel, settings } = dto;

    const [platformSettings, modelMarkupOverride, model] = await Promise.all([
      this.pricingSettings.getCurrent(),
      this.markupOverrides.getForModel(modelId),
      this.prisma.model.findUnique({ where: { id: modelId }, include: { prices: true } }),
    ]);

    if (!model) {
      return {
        status: "PRICING_NOT_CONFIGURED",
        error: "Pricing is not configured for this template.",
      };
    }

    const prices = Array.isArray((model as any)?.prices) ? (model as any).prices : [];

    const snapshot = resolvePricingSnapshot({
      modelId,
      accessLevel,
      prices,
      platformSettings,
      modelMarkupOverride,
      now: new Date(),
      resolution: settings.resolution ?? undefined,
      audio: settings.audio ?? undefined,
      durationSeconds: settings.duration!,
      creditCostOverride: undefined,
      hasReferenceVideo: settings.hasReferenceVideo ?? false,
      referenceVideoSeconds: settings.referenceVideoDurationSec ?? null,
    });

    if (snapshot.providerCostMicros === 0 && snapshot.creditsCharged === 0 && accessLevel !== "FREE") {
      return {
        status: "PRICING_NOT_CONFIGURED",
        error: "Pricing is not configured for this template.",
      };
    }

    const providerCostUsd = snapshot.providerCostMicros / 1_000_000;
    const customerPriceUsd = snapshot.customerPriceMicros / 1_000_000;

    return {
      status: "CONFIGURED",
      pricingType: snapshot.pricingType,
      providerCostMicros: snapshot.providerCostMicros,
      providerCostUsd: Math.round(providerCostUsd * 100000) / 100000,
      markupPercent: snapshot.markupPercent,
      customerPriceUsd: Math.round(customerPriceUsd * 100000) / 100000,
      creditsPerGeneration: snapshot.creditsCharged,
      creditConversion: snapshot.creditsPerUsd,
      matchedPriceId: snapshot.matchedPriceId,
      matchedPriceVariantKey: snapshot.matchedPriceVariantKey,
      hasReferenceVideo: snapshot.hasReferenceVideo,
      referenceVideoSeconds: snapshot.referenceVideoSeconds,
      billableInputSeconds: snapshot.billableInputSeconds,
      billableOutputSeconds: snapshot.billableOutputSeconds,
      matchedPricingRuleId: snapshot.matchedPricingRuleId,
    };
  }
}
