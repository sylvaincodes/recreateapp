import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  CreatePriceInput,
  UpdatePriceInput,
  ModelPrice,
} from "@repo/shared";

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
        effectiveFrom: dto.effectiveFrom,
      },
    });
    if (existing) {
      throw new BadRequestException("Price for this model and effective date already exists");
    }
    return this.prisma.modelPrice.create({
      data: {
        modelId: dto.modelId,
        effectiveFrom: dto.effectiveFrom,
        resolution: dto.resolution,
        audio: dto.audio,
        pricePerMicros: dto.pricePerMicros,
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
        ...(dto.resolution !== undefined ? { resolution: dto.resolution } : {}),
        ...(dto.audio !== undefined ? { audio: dto.audio } : {}),
        ...(dto.pricePerMicros !== undefined ? { pricePerMicros: dto.pricePerMicros } : {}),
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

