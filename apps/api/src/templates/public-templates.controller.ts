import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import {
  pricingPreviewRequestSchema,
  resolvePricingSnapshot,
  type PricingPreviewRequest,
} from "@repo/shared";
import { parsePagination } from "../common/pagination.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { MarkupOverridesService } from "../markup-overrides/markup-overrides.service.js";
import { PricingSettingsService } from "../pricing-settings/pricing-settings.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { TemplatesService } from "./templates.service.js";

@Controller("templates")
export class PublicTemplatesController {
  constructor(
    private readonly templatesService: TemplatesService,
    private readonly pricingSettings: PricingSettingsService,
    private readonly markupOverrides: MarkupOverridesService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @ApiOperation({ summary: "List published templates" })
  async getAll(
    @Query("search") search?: string,
    @Query("categoryId") categoryId?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    const pagination = parsePagination(limit, cursor, 20);
    const result = await this.templatesService.getAllPublishedTemplates({
      search,
      categoryId,
      ...pagination,
    });
    return {
      ...result,
      items: result.items.map((t) => this.stripProviderCost(t)),
    };
  }

  @Get("categories")
  @ApiOperation({ summary: "List categories with published templates" })
  async getCategories() {
    return this.templatesService.getPublishedCategories();
  }

  @Get(":slug")
  @ApiOperation({ summary: "Get published template by slug" })
  async getBySlug(@Param("slug") slug: string) {
    const template = await this.templatesService.getTemplateBySlug(slug);
    return this.stripProviderCost(template);
  }

  private stripProviderCost(template: any): any {
    const stripVersion = (v: any) => {
      const { ...rest } = v;
      return rest;
    };

    return {
      ...template,
      activeVersion: template.activeVersion
        ? stripVersion(template.activeVersion)
        : null,
      draftVersion: template.draftVersion
        ? stripVersion(template.draftVersion)
        : null,
      versions: Array.isArray(template.versions)
        ? template.versions.map(stripVersion)
        : undefined,
    };
  }

  @Post("pricing-preview")
  @ApiOperation({ summary: "Preview pricing for a template generation" })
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
