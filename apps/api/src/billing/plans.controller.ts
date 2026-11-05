import {
  Controller,
  Get,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

@Controller("plans")
export class PlansController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async getAll() {
    const plans = await this.prisma.subscriptionPlan.findMany({
      where: {
        isActive: true,
        isPublic: true,
      },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        displayName: true,
        description: true,
        priceCents: true,
        interval: true,
        intervalCount: true,
        creditsPerMonth: true,
        features: true,
        sortOrder: true,
      },
    });

    return plans;
  }
}
