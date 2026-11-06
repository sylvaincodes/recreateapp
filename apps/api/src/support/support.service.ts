import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { CreditsService } from "../credits/credits.service.js";

const MAX_SUPPORT_CREDIT_GRANT = 50;

@Injectable()
export class SupportService {
  private readonly logger = new Logger(SupportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly credits: CreditsService,
  ) {}

  async getUserProfile(userId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        credits: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!profile) {
      throw new NotFoundException(`Profile ${userId} not found`);
    }

    return profile;
  }

  async getUserGenerations(userId: string, limit = 20) {
    const generations = await this.prisma.generation.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        status: true,
        templateId: true,
        templateVersionId: true,
        modelId: true,
        creditsReserved: true,
        creditsSpent: true,
        failureReason: true,
        createdAt: true,
        completedAt: true,
      },
    });

    return generations;
  }

  async grantSupportCredits(
    targetUserId: string,
    amount: number,
    reason: string,
    actorId: string,
  ) {
    if (amount <= 0) {
      throw new BadRequestException("Grant amount must be positive");
    }

    if (amount > MAX_SUPPORT_CREDIT_GRANT) {
      throw new ForbiddenException(
        `Support credit grants are limited to ${MAX_SUPPORT_CREDIT_GRANT} credits`,
      );
    }

    const target = await this.prisma.profile.findUnique({
      where: { id: targetUserId },
    });

    if (!target) {
      throw new NotFoundException(`Profile ${targetUserId} not found`);
    }

    const result = await this.credits.adjustCredits({
      userId: targetUserId,
      amount,
      reason: `Support credit grant: ${reason}`,
      actorId,
    });

    await this.auditLogs.log(
      actorId,
      "support.credit.grant",
      "Profile",
      targetUserId,
      { credits: target.credits },
      { credits: result.balance, granted: amount, reason },
    );

    this.logger.log(
      `Support ${actorId} granted ${amount} credits to user ${targetUserId}: ${reason}`,
    );

    return result;
  }
}
