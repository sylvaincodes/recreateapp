import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { CreditTransactionType } from "@prisma/client";

@Injectable()
export class CreditsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async getBalance(userId: string): Promise<{ balance: number }> {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
      select: { credits: true },
    });

    if (!profile) {
      throw new NotFoundException(`Profile ${userId} not found`);
    }

    return { balance: profile.credits };
  }

  private async recordTransaction({
    userId,
    type,
    amount,
    balanceAfter,
    referenceType,
    referenceId,
    reason,
  }: {
    userId: string;
    type: CreditTransactionType;
    amount: number;
    balanceAfter: number;
    referenceType?: string;
    referenceId?: string;
    reason?: string;
  }) {
    return this.prisma.creditTransaction.create({
      data: {
        userId,
        type,
        amount,
        balanceAfter,
        ...(referenceType ? { referenceType } : {}),
        ...(referenceId ? { referenceId } : {}),
        ...(reason ? { reason } : {}),
      },
    });
  }

  async reserveCredits({
    userId,
    amount,
    reason,
    referenceType,
    referenceId,
  }: {
    userId: string;
    amount: number;
    reason?: string;
    referenceType?: string;
    referenceId?: string;
  }): Promise<{ balance: number; reserved: number }> {
    if (amount <= 0) {
      throw new BadRequestException("Reservation amount must be positive");
    }

    return this.prisma.$transaction(async (tx) => {
      // Fetch all credit buckets with remaining amount, ordered by priority
      const buckets = await tx.creditBucket.findMany({
        where: {
          userId,
          remainingAmount: { gt: 0 },
        },
        orderBy: [
          { type: "asc" }, // SUBSCRIPTION comes before PURCHASE alphabetically
          { expiresAt: "asc" }, // earliest expiry first
        ],
      });

      if (buckets.length === 0) {
        throw new ForbiddenException(
          "Insufficient credits: no credit buckets available",
        );
      }

      const totalAvailable = buckets.reduce(
        (sum, b) => sum + b.remainingAmount,
        0,
      );

      if (totalAvailable < amount) {
        throw new ForbiddenException(
          `Insufficient credits: ${totalAvailable} available, ${amount} required`,
        );
      }

      // Allocate credits from buckets
      let remainingAmount = amount;
      const allocations: Array<{
        bucketId: string;
        bucketType: string;
        amount: number;
      }> = [];

      for (const bucket of buckets) {
        if (remainingAmount <= 0) break;

        const deduct = Math.min(bucket.remainingAmount, remainingAmount);

        await tx.creditBucket.update({
          where: { id: bucket.id },
          data: {
            remainingAmount: bucket.remainingAmount - deduct,
          },
        });

        allocations.push({
          bucketId: bucket.id,
          bucketType: bucket.type,
          amount: deduct,
        });

        remainingAmount -= deduct;
      }

      // Generate a single allocationId for this reservation
      const allocationId = `alloc:${userId}:${Date.now()}`;

      // Record one CreditTransaction per bucket allocation
      for (const alloc of allocations) {
        await tx.creditTransaction.create({
          data: {
            userId,
            type: CreditTransactionType.RESERVE,
            creditType: alloc.bucketType as any,
            amount: alloc.amount,
            balanceAfter: 0, // Will be updated after all allocations
            referenceType,
            referenceId,
            provider: "STRIPE",
            allocationId,
            reason,
          },
        });
      }

      // Update Profile.credits as cached aggregate
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits - amount;

      await tx.profile.update({
        where: { id: userId },
        data: { credits: newBalance },
      });

      // Update balanceAfter on all transactions
      await tx.creditTransaction.updateMany({
        where: {
          userId,
          allocationId,
          type: CreditTransactionType.RESERVE,
        },
        data: {
          balanceAfter: newBalance,
        },
      });

      await tx.auditLog.create({
        data: {
          actor: userId,
          action: "credits.reserve",
          entity: "Profile",
          entityId: userId,
          after: { credits: newBalance, reserved: amount },
        },
      });

      return { balance: newBalance, reserved: amount };
    });
  }

  async captureCredits({
    userId,
    amount,
    reason,
    referenceType,
    referenceId,
  }: {
    userId: string;
    amount: number;
    reason?: string;
    referenceType?: string;
    referenceId?: string;
  }): Promise<{ balance: number; spent: number }> {
    if (amount <= 0) {
      throw new BadRequestException("Capture amount must be positive");
    }

    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits; // credits already reserved, just record capture

      await tx.creditTransaction.create({
        data: {
          userId,
          type: CreditTransactionType.CAPTURE,
          amount,
          balanceAfter: newBalance,
          ...(referenceType ? { referenceType } : {}),
          ...(referenceId ? { referenceId } : {}),
          ...(reason ? { reason } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actor: userId,
          action: "credits.capture",
          entity: "Profile",
          entityId: userId,
          after: { credits: newBalance, spent: amount },
        },
      });

      return { balance: newBalance, spent: amount };
    });
  }

  async refundCredits({
    userId,
    amount,
    reason,
    referenceType,
    referenceId,
  }: {
    userId: string;
    amount: number;
    reason?: string;
    referenceType?: string;
    referenceId?: string;
  }): Promise<{ balance: number; refunded: number }> {
    if (amount <= 0) {
      throw new BadRequestException("Refund amount must be positive");
    }

    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits + amount;

      await tx.profile.update({
        where: { id: userId },
        data: { credits: newBalance },
      });

      await tx.creditTransaction.create({
        data: {
          userId,
          type: CreditTransactionType.REFUND,
          amount,
          balanceAfter: newBalance,
          ...(referenceType ? { referenceType } : {}),
          ...(referenceId ? { referenceId } : {}),
          ...(reason ? { reason } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actor: userId,
          action: "credits.refund",
          entity: "Profile",
          entityId: userId,
          after: { credits: newBalance, refunded: amount },
        },
      });

      return { balance: newBalance, refunded: amount };
    });
  }

  async refundCreditsFromStripeRefund({
    userId,
    amount,
    reason,
    referenceId,
  }: {
    userId: string;
    amount: number;
    reason: string;
    referenceId: string;
  }): Promise<{ balance: number; refunded: number }> {
    if (amount <= 0) {
      throw new BadRequestException("Refund amount must be positive");
    }

    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits - amount;

      await tx.profile.update({
        where: { id: userId },
        data: { credits: newBalance },
      });

      await tx.creditTransaction.create({
        data: {
          userId,
          type: CreditTransactionType.REFUND,
          amount,
          balanceAfter: newBalance,
          ...(referenceId ? { referenceId } : {}),
          ...(reason ? { reason } : {}),
        },
      });

      await tx.auditLog.create({
        data: {
          actor: userId,
          action: "credits.refund",
          entity: "Profile",
          entityId: userId,
          after: { credits: newBalance, refunded: amount },
        },
      });

      return { balance: newBalance, refunded: amount };
    });
  }

  async refundCreditsToBuckets({
    userId,
    allocationId,
    reason,
  }: {
    userId: string;
    allocationId: string;
    reason?: string;
  }): Promise<{ balance: number; refunded: number }> {
    // Find all RESERVE transactions with this allocationId
    const reservations = await this.prisma.creditTransaction.findMany({
      where: {
        userId,
        type: CreditTransactionType.RESERVE,
        allocationId,
      },
    });

    if (reservations.length === 0) {
      throw new NotFoundException(
        `No reservation found with allocationId ${allocationId}`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      let totalRefunded = 0;

      for (const reservation of reservations) {
        // Add amount back to the bucket
        await tx.creditBucket.update({
          where: { id: reservation.bucketId as string },
          data: {
            remainingAmount: {
              increment: reservation.amount,
            },
          },
        });

        totalRefunded += reservation.amount;
      }

      // Get profile for balance update
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits + totalRefunded;

      await tx.profile.update({
        where: { id: userId },
        data: { credits: newBalance },
      });

      // Record refund transactions
      for (const reservation of reservations) {
        await tx.creditTransaction.create({
          data: {
            userId,
            type: CreditTransactionType.REFUND,
            creditType: reservation.creditType as any,
            amount: reservation.amount,
            balanceAfter: newBalance,
            referenceType: "Generation",
            referenceId: reservation.referenceId,
            provider: "STRIPE",
            allocationId,
            reason: reason || `Generation failed: refunded ${reservation.amount} credits`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actor: userId,
          action: "credits.refund",
          entity: "Profile",
          entityId: userId,
          after: { credits: newBalance, refunded: totalRefunded },
        },
      });

      return { balance: newBalance, refunded: totalRefunded };
    });
  }

  async adjustCredits({
    userId,
    amount,
    reason,
    actorId,
  }: {
    userId: string;
    amount: number;
    reason: string;
    actorId: string;
  }): Promise<{ balance: number; adjusted: number }> {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits + amount;

      if (newBalance < 0) {
        throw new BadRequestException(
          `Adjustment would result in negative balance: ${newBalance}`,
        );
      }

      await tx.profile.update({
        where: { id: userId },
        data: { credits: newBalance },
      });

      await tx.creditTransaction.create({
        data: {
          userId,
          type: CreditTransactionType.ADJUST,
          amount,
          balanceAfter: newBalance,
          reason,
        },
      });

      await tx.auditLog.create({
        data: {
          actor: actorId,
          action: "credits.adjust",
          entity: "Profile",
          entityId: userId,
          before: { credits: profile.credits },
          after: { credits: newBalance, adjusted: amount },
        },
      });

      return { balance: newBalance, adjusted: amount };
    });
  }

  async grantSubscriptionCredits({
    userId,
    amount,
    referenceId,
  }: {
    userId: string;
    amount: number;
    referenceId?: string;
  }): Promise<{ balance: number; granted: number }> {
    if (amount <= 0) {
      throw new BadRequestException("Grant amount must be positive");
    }

    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits + amount;

      await tx.profile.update({
        where: { id: userId },
        data: { credits: newBalance },
      });

      await tx.creditTransaction.create({
        data: {
          userId,
          type: CreditTransactionType.SUBSCRIPTION_GRANT,
          amount,
          balanceAfter: newBalance,
          ...(referenceId ? { referenceId } : {}),
          reason: `Monthly subscription credit grant`,
        },
      });

      await tx.auditLog.create({
        data: {
          actor: userId,
          action: "credits.subscription_grant",
          entity: "Profile",
          entityId: userId,
          after: { credits: newBalance, granted: amount },
        },
      });

      return { balance: newBalance, granted: amount };
    });
  }

  async purchaseCredits({
    userId,
    amount,
  }: {
    userId: string;
    amount: number;
  }): Promise<{ balance: number; purchased: number }> {
    if (amount <= 0) {
      throw new BadRequestException("Purchase amount must be positive");
    }

    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits + amount;

      await tx.profile.update({
        where: { id: userId },
        data: { credits: newBalance },
      });

      await tx.creditTransaction.create({
        data: {
          userId,
          type: CreditTransactionType.PURCHASE,
          amount,
          balanceAfter: newBalance,
          reason: `Credit purchase`,
        },
      });

      await tx.auditLog.create({
        data: {
          actor: userId,
          action: "credits.purchase",
          entity: "Profile",
          entityId: userId,
          after: { credits: newBalance, purchased: amount },
        },
      });

      return { balance: newBalance, purchased: amount };
    });
  }

  async getLedger(userId: string, limit = 50) {
    return this.prisma.creditTransaction.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
    });
  }
}
