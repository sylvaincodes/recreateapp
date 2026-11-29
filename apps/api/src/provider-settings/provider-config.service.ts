import { Injectable, Logger } from "@nestjs/common";
import { ProviderKey } from "@prisma/client";
import {
  PROVIDER_UNAVAILABLE_MESSAGE,
  type ProviderCatalogResponse,
  type ProviderConfigResponse,
  type ProviderConfigUpdateInput,
} from "@repo/shared";
import { VideoProviderError } from "@repo/shared/video";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { ProviderSpendReservationsService } from "./provider-spend-reservations.service.js";

type ProviderConfigRow = {
  provider: ProviderKey;
  enabled: boolean;
  dailySpendCapMicros: bigint;
  disabledReason: string | null;
  disabledAt: Date | null;
  updatedBy: string | null;
  updatedAt: Date;
};

@Injectable()
export class ProviderConfigService {
  private readonly logger = new Logger(ProviderConfigService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reservations: ProviderSpendReservationsService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async list(): Promise<ProviderConfigResponse[]> {
    const rows = await this.prisma.providerConfig.findMany({
      orderBy: { provider: "asc" },
    });

    return Promise.all(
      rows.map(async (row) => ({
        ...this.toResponse(row),
        spentTodayMicros: await this.reservations.getSpendForProvider(
          row.provider,
        ),
      })),
    );
  }

  /**
   * Read-only catalogue used by the template model picker. Guarded by
   * `models:read` so template editors can see availability without being able
   * to change provider settings.
   */
  async getCatalog(): Promise<ProviderCatalogResponse> {
    const [configs, prices] = await Promise.all([
      this.prisma.providerConfig.findMany({
        where: { enabled: true },
        select: { provider: true },
      }),
      this.prisma.modelPrice.findMany({
        where: {
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: new Date() } }],
        },
        select: {
          modelId: true,
          pricingType: true,
          pricePerUnitMicros: true,
          audio: true,
          resolution: true,
          effectiveTo: true,
        },
      }),
    ]);

    return {
      enabledProviders: configs.map((config) => config.provider),
      prices: prices.map((price) => ({
        modelId: price.modelId,
        pricingType: price.pricingType,
        pricePerUnitMicros: price.pricePerUnitMicros,
        audio: price.audio,
        resolution: price.resolution,
        effectiveTo: price.effectiveTo,
      })),
    };
  }

  async assertAvailable(provider: ProviderKey): Promise<void> {
    const config = await this.prisma.providerConfig.findUnique({
      where: { provider },
    });
    if (!config?.enabled) {
      throw new VideoProviderError("PROVIDER_DISABLED", PROVIDER_UNAVAILABLE_MESSAGE);
    }

    const spentMicros = await this.reservations.getSpendForProvider(provider);
    if (spentMicros >= Number(config.dailySpendCapMicros)) {
      throw new VideoProviderError("PROVIDER_CAP_REACHED", PROVIDER_UNAVAILABLE_MESSAGE);
    }
  }

  async update(
    provider: ProviderKey,
    input: ProviderConfigUpdateInput,
    actor: string,
  ): Promise<ProviderConfigResponse> {
    const before = await this.prisma.providerConfig.findUnique({
      where: { provider },
    });

    const updated = await this.prisma.providerConfig.update({
      where: { provider },
      data: {
        enabled: input.enabled,
        dailySpendCapMicros: BigInt(input.dailySpendCapMicros),
        disabledReason: input.enabled ? null : (input.disabledReason ?? null),
        disabledAt: input.enabled ? null : new Date(),
        updatedBy: actor,
      },
    });

    await this.auditLogs.log(
      actor,
      "provider.config.update",
      "ProviderConfig",
      provider,
      before ? this.auditRow(before) : undefined,
      this.auditRow(updated),
    );

    return {
      ...this.toResponse(updated),
      spentTodayMicros: await this.reservations.getSpendForProvider(provider),
    };
  }

  async disable(
    provider: ProviderKey,
    reason: string,
    actor: string,
  ): Promise<ProviderConfigResponse> {
    const before = await this.prisma.providerConfig.findUnique({
      where: { provider },
    });
    if (!before) {
      throw new VideoProviderError("PROVIDER_DISABLED", PROVIDER_UNAVAILABLE_MESSAGE);
    }

    const updated = await this.prisma.providerConfig.update({
      where: { provider },
      data: {
        enabled: false,
        disabledReason: reason.slice(0, 500),
        disabledAt: new Date(),
        updatedBy: actor,
      },
    });

    await this.auditLogs.log(
      actor,
      "provider.config.disable",
      "ProviderConfig",
      provider,
      this.auditRow(before),
      this.auditRow(updated),
    );

    this.logger.warn(`Provider ${provider} disabled: ${reason.slice(0, 500)}`);

    return {
      ...this.toResponse(updated),
      spentTodayMicros: await this.reservations.getSpendForProvider(provider),
    };
  }

  private toResponse(row: ProviderConfigRow): ProviderConfigResponse {
    return {
      provider: row.provider,
      enabled: row.enabled,
      dailySpendCapMicros: Number(row.dailySpendCapMicros),
      disabledReason: row.disabledReason,
      disabledAt: row.disabledAt,
      updatedBy: row.updatedBy,
      updatedAt: row.updatedAt,
      spentTodayMicros: 0,
    };
  }

  private auditRow(row: ProviderConfigRow): Record<string, unknown> {
    return {
      provider: row.provider,
      enabled: row.enabled,
      dailySpendCapMicros: row.dailySpendCapMicros.toString(),
      disabledReason: row.disabledReason,
      disabledAt: row.disabledAt?.toISOString() ?? null,
      updatedBy: row.updatedBy,
    };
  }
}
