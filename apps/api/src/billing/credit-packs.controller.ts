import {
  Controller,
  Get,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

@Controller("credit-packs")
export class CreditPacksController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getAll() {
    const packs = await this.prisma.creditPack.findMany({
      where: {
        isActive: true,
      },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        credits: true,
        priceCents: true,
      },
    });

    return packs;
  }
}
