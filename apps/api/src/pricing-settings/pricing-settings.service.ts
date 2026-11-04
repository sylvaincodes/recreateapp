import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

export interface CreatePricingSettingsDTO {
  creditsPerUsd: number;
  defaultMarkupPercent: number;
  effectiveFrom: string;
  effectiveTo?: string;
  createdBy: string;
}

export interface UpdatePricingSettingsDTO {
  creditsPerUsd?: number;
  defaultMarkupPercent?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  createdBy?: string;
}

@Injectable()
export class PricingSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getCurrent(now?: Date) {
    const nowTs = now ?? new Date();
    const settings = await this.prisma.platformPricingSettings.findFirst({
      where: {
        effectiveFrom: { lte: nowTs },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: nowTs } }],
      },
      orderBy: { effectiveFrom: "desc" },
    });
    return settings;
  }

  async create(dto: CreatePricingSettingsDTO) {
    // Allow small clock skew so "effective now" requests from clients succeed,
    // but still reject back-dated versions.
    const now = new Date();
    const requestedFrom = new Date(dto.effectiveFrom);
    if (requestedFrom < new Date(now.getTime() - 5 * 60 * 1000)) {
      throw new BadRequestException(
        "effectiveFrom cannot be more than 5 minutes in the past",
      );
    }
    const effectiveFrom = requestedFrom < now ? now : requestedFrom;

    return this.prisma.$transaction(async (tx) => {
      // Close the currently effective version by setting effectiveTo = effectiveFrom of new version
      await tx.platformPricingSettings.updateMany({
        where: {
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: effectiveFrom } }],
        },
        data: {
          effectiveTo: effectiveFrom,
        },
      });

      return tx.platformPricingSettings.create({
        data: {
          creditsPerUsd: dto.creditsPerUsd,
          defaultMarkupPercent: dto.defaultMarkupPercent,
          effectiveFrom,
          effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
          createdBy: dto.createdBy,
        },
      });
    });
  }

  async update(id: string, dto: UpdatePricingSettingsDTO) {
    const existing = await this.prisma.platformPricingSettings.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Pricing settings ${id} not found`);
    }

    // Prevent modifying an already-effective version
    const now = new Date();
    const isEffective =
      existing.effectiveFrom <= now &&
      (!existing.effectiveTo || existing.effectiveTo > now);
    if (isEffective) {
      throw new BadRequestException(
        "Cannot modify an effective pricing version. Create a new version instead.",
      );
    }

    return this.prisma.platformPricingSettings.update({
      where: { id },
      data: {
        ...(dto.creditsPerUsd !== undefined ? { creditsPerUsd: dto.creditsPerUsd } : {}),
        ...(
          dto.defaultMarkupPercent !== undefined
            ? { defaultMarkupPercent: dto.defaultMarkupPercent }
            : {}
        ),
        ...(dto.effectiveFrom !== undefined ? { effectiveFrom: new Date(dto.effectiveFrom) } : {}),
        ...(dto.effectiveTo !== undefined ? { effectiveTo: new Date(dto.effectiveTo) } : {}),
        ...(dto.createdBy !== undefined ? { createdBy: dto.createdBy } : {}),
      },
    });
  }

  async getAll() {
    return this.prisma.platformPricingSettings.findMany({
      orderBy: { effectiveFrom: "desc" },
    });
  }
}
