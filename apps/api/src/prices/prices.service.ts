import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import { CreatePriceInput, UpdatePriceInput } from "@repo/shared";

@Injectable()
export class PricesService {
  constructor(private readonly prisma: PrismaService) {}

  async getAll() {
    return this.prisma.modelPrice.findMany({
      orderBy: { effectiveFrom: "desc" },
    });
  }

  async getById(id: string) {
    const price = await this.prisma.modelPrice.findUnique({
      where: { id },
    });
    if (!price) {
      throw new NotFoundException(`Price ${id} not found`);
    }
    return price;
  }

  async create(dto: CreatePriceInput) {
    const existing = await this.prisma.modelPrice.findFirst({
      where: {
        modelId: dto.modelId,
        variantKey: dto.variantKey,
        effectiveFrom: dto.effectiveFrom,
      },
    });
    if (existing) {
      throw new BadRequestException(
        "Price for this model, variant, and effective date already exists",
      );
    }
    return this.prisma.modelPrice.create({
      data: {
        modelId: dto.modelId,
        pricingType: dto.pricingType,
        billingBasis: dto.billingBasis,
        resolution: dto.resolution ?? null,
        audio: dto.audio ?? null,
        pricePerUnitMicros: dto.pricePerUnitMicros,
        pricingConfig:
          dto.pricingConfig === undefined || dto.pricingConfig === null
            ? Prisma.JsonNull
            : (dto.pricingConfig as Prisma.InputJsonValue),
        variantKey: dto.variantKey,
        effectiveFrom: dto.effectiveFrom,
        effectiveTo: dto.effectiveTo ?? null,
      },
    });
  }

  async update(id: string, dto: UpdatePriceInput) {
    const price = await this.prisma.modelPrice.findUnique({
      where: { id },
    });
    if (!price) {
      throw new NotFoundException(`Price ${id} not found`);
    }
    return this.prisma.modelPrice.update({
      where: { id },
      data: {
        ...(dto.effectiveFrom !== undefined ? { effectiveFrom: dto.effectiveFrom } : {}),
        ...(dto.pricingType !== undefined ? { pricingType: dto.pricingType } : {}),
        ...(dto.billingBasis !== undefined ? { billingBasis: dto.billingBasis } : {}),
        ...(dto.resolution !== undefined ? { resolution: dto.resolution } : {}),
        ...(dto.audio !== undefined ? { audio: dto.audio } : {}),
        ...(dto.pricePerUnitMicros !== undefined ? { pricePerUnitMicros: dto.pricePerUnitMicros } : {}),
        ...(dto.pricingConfig !== undefined
          ? {
              pricingConfig:
                dto.pricingConfig === null
                  ? Prisma.JsonNull
                  : (dto.pricingConfig as Prisma.InputJsonValue),
            }
          : {}),
        ...(dto.variantKey !== undefined ? { variantKey: dto.variantKey } : {}),
        ...(dto.effectiveTo !== undefined ? { effectiveTo: dto.effectiveTo } : {}),
      },
    });
  }

  async delete(id: string) {
    const price = await this.prisma.modelPrice.findUnique({
      where: { id },
    });
    if (!price) {
      throw new NotFoundException(`Price ${id} not found`);
    }
    // Prices are append-only; deletion not allowed
    throw new BadRequestException("Price entries are append-only and cannot be deleted");
  }
}
