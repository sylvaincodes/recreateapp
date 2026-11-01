import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  CreateCreditTierInput,
  UpdateCreditTierInput,
  CreditTier,
} from "@repo/shared";

@Injectable()
export class CreditTiersService {
  constructor(private readonly prisma: PrismaService) {}

  async getAll() {
    return this.prisma.creditTier.findMany({
      orderBy: { credits: "asc" },
    });
  }

  async getById(id: string) {
    const tier = await this.prisma.creditTier.findUnique({
      where: { id },
    });
    if (!tier) {
      throw new NotFoundException(`Credit tier ${id} not found`);
    }
    return tier;
  }

  async create(dto: CreateCreditTierInput) {
    return this.prisma.creditTier.create({
      data: {
        name: dto.name,
        credits: dto.credits,
      },
    });
  }

  async update(id: string, dto: UpdateCreditTierInput) {
    const tier = await this.prisma.creditTier.findUnique({
      where: { id },
    });
    if (!tier) {
      throw new NotFoundException(`Credit tier ${id} not found`);
    }
    return this.prisma.creditTier.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.credits !== undefined ? { credits: dto.credits } : {}),
      },
    });
  }

  async delete(id: string) {
    const tier = await this.prisma.creditTier.findUnique({
      where: { id },
    });
    if (!tier) {
      throw new NotFoundException(`Credit tier ${id} not found`);
    }
    return this.prisma.creditTier.delete({ where: { id } });
  }
}
