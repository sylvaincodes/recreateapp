import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

export interface CreateMarkupOverrideDTO {
  modelId: string;
  markupPercent: number;
  effectiveFrom: string;
  effectiveTo?: string;
  createdBy: string;
}

export interface UpdateMarkupOverrideDTO {
  markupPercent?: number;
  effectiveFrom?: string;
  effectiveTo?: string;
  createdBy?: string;
}

@Injectable()
export class MarkupOverridesService {
  constructor(private readonly prisma: PrismaService) {}

  async getForModel(modelId: string, now?: Date) {
    const nowTs = now ?? new Date();
    return this.prisma.modelMarkupOverride.findFirst({
      where: {
        modelId,
        effectiveFrom: { lte: nowTs },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: nowTs } }],
      },
      orderBy: { effectiveFrom: "desc" },
    });
  }

  async getAll(modelId?: string) {
    return this.prisma.modelMarkupOverride.findMany({
      where: modelId ? { modelId } : undefined,
      orderBy: { effectiveFrom: "desc" },
    });
  }

  async create(dto: CreateMarkupOverrideDTO) {
    const effectiveFrom = new Date(dto.effectiveFrom);
    if (effectiveFrom < new Date()) {
      throw new BadRequestException("effectiveFrom cannot be in the past");
    }

    // Validate model exists
    const model = await this.prisma.model.findUnique({
      where: { id: dto.modelId },
    });
    if (!model) {
      throw new NotFoundException(`Model ${dto.modelId} not found`);
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.modelMarkupOverride.updateMany({
        where: {
          modelId: dto.modelId,
          OR: [{ effectiveTo: null }, { effectiveTo: { gt: effectiveFrom } }],
        },
        data: {
          effectiveTo: effectiveFrom,
        },
      });

      return tx.modelMarkupOverride.create({
        data: {
          modelId: dto.modelId,
          markupPercent: dto.markupPercent,
          effectiveFrom,
          effectiveTo: dto.effectiveTo ? new Date(dto.effectiveTo) : null,
          createdBy: dto.createdBy,
        },
      });
    });
  }

  async update(id: string, dto: UpdateMarkupOverrideDTO) {
    const existing = await this.prisma.modelMarkupOverride.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Markup override ${id} not found`);
    }

    const now = new Date();
    const isEffective =
      existing.effectiveFrom <= now &&
      (!existing.effectiveTo || existing.effectiveTo > now);
    if (isEffective) {
      throw new BadRequestException(
        "Cannot modify an effective markup override. Create a new version instead.",
      );
    }

    return this.prisma.modelMarkupOverride.update({
      where: { id },
      data: {
        ...(dto.markupPercent !== undefined ? { markupPercent: dto.markupPercent } : {}),
        ...(dto.effectiveFrom !== undefined ? { effectiveFrom: new Date(dto.effectiveFrom) } : {}),
        ...(dto.effectiveTo !== undefined ? { effectiveTo: new Date(dto.effectiveTo) } : {}),
        ...(dto.createdBy !== undefined ? { createdBy: dto.createdBy } : {}),
      },
    });
  }

  async delete(id: string) {
    const existing = await this.prisma.modelMarkupOverride.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Markup override ${id} not found`);
    }
    return this.prisma.modelMarkupOverride.delete({ where: { id } });
  }
}
