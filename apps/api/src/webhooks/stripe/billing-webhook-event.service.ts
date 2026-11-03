import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service.js";
import {
  BillingProvider,
  BillingWebhookEvent,
} from "@repo/shared";

@Injectable()
export class BillingWebhookEventService {
  private readonly logger = new Logger(BillingWebhookEventService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findByEventId(
    provider: BillingProvider,
    providerEventId: string,
  ) {
    return this.prisma.billingWebhookEvent.findFirst({
      where: {
        provider,
        providerEventId,
      },
    });
  }

  async create(data: {
    provider: BillingProvider;
    providerEventId: string;
    eventType: string;
    processedAt: Date;
  }) {
    return this.prisma.billingWebhookEvent.create({
      data: {
        provider: data.provider,
        providerEventId: data.providerEventId,
        eventType: data.eventType,
        processedAt: data.processedAt,
      },
    });
  }

  async getAll() {
    return this.prisma.billingWebhookEvent.findMany({
      orderBy: { createdAt: "desc" },
    });
  }

  async getByProvider(provider: BillingProvider) {
    return this.prisma.billingWebhookEvent.findMany({
      where: { provider },
      orderBy: { createdAt: "desc" },
    });
  }
}