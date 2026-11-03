import {
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { OutboxEventStatus, Prisma } from "@prisma/client";


@Injectable()
export class OutboxEventService {

  private readonly logger = new Logger(OutboxEventService.name);

  constructor(private readonly prisma: PrismaService) {}

  async createEvent(
    jobType: string,
    generationId: string | undefined,
    payload: Record<string, any>,
    delayMs: number,
  ) {
    const nextRunAt = new Date(Date.now() + delayMs);

    return this.prisma.outboxEvent.create({
      data: {
        jobType,
        ...(generationId ? { generationId } : {}),
        payload,
        status: OutboxEventStatus.PENDING,
        nextRunAt,
      },
    });
  }

  async getPendingEvents(limit = 10) {
    return this.prisma.outboxEvent.findMany({
      where: {
        status: OutboxEventStatus.PENDING,
        nextRunAt: { lte: new Date() },
      },
      orderBy: { nextRunAt: "asc" },
      take: limit,
    });
  }

  async claimEvents(ids: string[], workerId: string) {
    return this.prisma.outboxEvent.updateMany({
      where: {
        id: { in: ids },
        status: OutboxEventStatus.PENDING,
        lockedAt: null,
      },
      data: {
        lockedAt: new Date(),
        lockedBy: workerId,
      },
    });
  }

  async markPublished(jobType: string, generationId: string | undefined) {
    return this.prisma.outboxEvent.updateMany({
      where: {
        jobType,
        ...(generationId ? { generationId } : {}),
        status: OutboxEventStatus.PENDING,
      },
      data: {
        status: OutboxEventStatus.PUBLISHED,
        lockedAt: null,
        lockedBy: null,
      },
    });
  }

  async markFailed(id: string, incrementAttempt = true) {
    const updateData: Prisma.OutboxEventUpdateInput = {
      status: OutboxEventStatus.FAILED,
      lockedAt: null,
      lockedBy: null,
    };

    if (incrementAttempt) {
      updateData.attempts = { increment: 1 };
    }

    return this.prisma.outboxEvent.update({
      where: { id },
      data: updateData,
    });
  }

  async scheduleRetry(
    id: string,
    delayMs: number,
    incrementAttempt = true,
  ) {
    const updateData: Prisma.OutboxEventUpdateInput = {
      nextRunAt: new Date(Date.now() + delayMs),
      lockedAt: null,
      lockedBy: null,
    };

    if (incrementAttempt) {
      updateData.attempts = { increment: 1 };
    }

    return this.prisma.outboxEvent.update({
      where: { id },
      data: updateData,
    });
  }

  async getFailedEvents() {
    return this.prisma.outboxEvent.findMany({
      where: { status: OutboxEventStatus.FAILED },
      orderBy: { updatedAt: "desc" },
      take: 50,
    });
  }
}

