import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  type CreateCreditPackInput,
  type UpdateCreditPackInput,
  CreditPack,
} from "@repo/shared";

@Injectable()
export class CreditPacksService {
  private readonly logger = new Logger(CreditPacksService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getAllActive() {
    return this.prisma.creditPack.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
  }

  async getAll() {
    return this.prisma.creditPack.findMany({
      orderBy: { sortOrder: "asc" },
    });
  }

  async getById(id: string) {
    const pack = await this.prisma.creditPack.findUnique({
      where: { id },
    });
    if (!pack) {
      throw new NotFoundException(`Credit pack ${id} not found`);
    }
    return pack;
  }

  async create(dto: CreateCreditPackInput) {
    return this.prisma.creditPack.create({
      data: {
        name: dto.name,
        credits: dto.credits,
        priceCents: dto.priceCents,
        isActive: dto.isActive,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async update(id: string, dto: UpdateCreditPackInput) {
    const pack = await this.prisma.creditPack.findUnique({
      where: { id },
    });
    if (!pack) {
      throw new NotFoundException(`Credit pack ${id} not found`);
    }
    return this.prisma.creditPack.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.credits !== undefined ? { credits: dto.credits } : {}),
        ...(dto.priceCents !== undefined ? { priceCents: dto.priceCents } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
  }

  async purchase(userId: string, packId: string) {
    const pack = await this.prisma.creditPack.findUnique({
      where: { id: packId },
    });
    if (!pack) {
      throw new NotFoundException(`Credit pack ${packId} not found`);
    }
    if (!pack.isActive) {
      throw new BadRequestException(`Credit pack ${pack.name} is not active`);
    }

    return this.prisma.$transaction(async (tx) => {
      const bucket = await tx.creditBucket.create({
        data: {
          userId,
          type: "PURCHASE",
          initialAmount: pack.credits,
          remainingAmount: pack.credits,
          expiresAt: null,
          sourceType: "PURCHASE",
          sourceId: pack.id,
          idempotencyKey: `credit-pack:${pack.id}:purchase:${userId}:${Date.now()}`,
        },
      });

      const grant = await tx.creditGrant.create({
        data: {
          userId,
          credits: pack.credits,
          type: "PURCHASE",
          reason: `Purchased credit pack: ${pack.name}`,
          idempotencyKey: `credit-pack:${pack.id}:purchase:${userId}:${Date.now()}`,
        },
      });

      return { bucket, grant, pack };
    });
  }
}