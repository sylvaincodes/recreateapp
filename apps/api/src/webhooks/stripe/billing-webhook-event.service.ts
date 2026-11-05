import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service.js";
import { BillingProvider } from "@repo/shared";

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
    processedAt?: Date | null;
  }) {
    return this.prisma.billingWebhookEvent.create({
      data: {
        provider: data.provider,
        providerEventId: data.providerEventId,
        eventType: data.eventType,
        ...(data.processedAt !== undefined ? { processedAt: data.processedAt } : {}),
      },
    });
  }

  async markProcessed(
    provider: BillingProvider,
    providerEventId: string,
  ) {
    return this.prisma.billingWebhookEvent.updateMany({
      where: {
        provider,
        providerEventId,
        processedAt: null,
      },
      data: {
        processedAt: new Date(),
      },
    });
  }

  async release(provider: BillingProvider, providerEventId: string) {
    return this.prisma.billingWebhookEvent.deleteMany({
      where: {
        provider,
        providerEventId,
        processedAt: null,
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