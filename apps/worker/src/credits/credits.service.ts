import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { CreditTransactionType, Prisma } from "@prisma/client";


@Injectable()
export class CreditsService {

  private readonly logger = new Logger(CreditsService.name);

  constructor(private readonly prisma: PrismaService) {}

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

  async reserveCredits({
    userId,
    amount,
    generationId,
  }: {
    userId: string;
    amount: number;
    generationId: string;
  }): Promise<{ balance: number; reserved: number }> {
    if (amount <= 0) {
      throw new Error("Reservation amount must be positive");
    }

    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      if (profile.credits < amount) {
        throw new ForbiddenException(
          `Insufficient credits: ${profile.credits} available, ${amount} required`,
        );
      }

      const newBalance = profile.credits - amount;

      await tx.profile.update({
        where: { id: userId },
        data: { credits: newBalance },
      });

      await tx.creditTransaction.create({
        data: {
          userId,
          type: CreditTransactionType.RESERVE,
          amount,
          balanceAfter: newBalance,
          referenceType: "Generation",
          referenceId: generationId,
          reason: `Generation reservation`,
        },
      });

      return { balance: newBalance, reserved: amount };
    });
  }

  async refundCredits(
    {
      userId,
      amount,
      generationId,
      reason,
    }: {
      userId: string;
      amount: number;
      generationId: string;
      reason: string;
    },
    tx?: Prisma.TransactionClient,
  ): Promise<{ balance: number; refunded: number }> {
    if (amount <= 0) {
      throw new Error("Refund amount must be positive");
    }

    if (tx) {
      return this.refundCreditsWithClient(tx, {
        userId,
        amount,
        generationId,
        reason,
      });
    }

    return this.prisma.$transaction((client) =>
      this.refundCreditsWithClient(client, {
        userId,
        amount,
        generationId,
        reason,
      }),
    );
  }

  private async refundCreditsWithClient(
    tx: Prisma.TransactionClient,
    {
      userId,
      amount,
      generationId,
      reason,
    }: {
      userId: string;
      amount: number;
      generationId: string;
      reason: string;
    },
  ): Promise<{ balance: number; refunded: number }> {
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
        referenceType: "Generation",
        referenceId: generationId,
        reason,
      },
    });

    return { balance: newBalance, refunded: amount };
  }

  async finalizeCredits({
    userId,
    amount,
    generationId,
  }: {
    userId: string;
    amount: number;
    generationId: string;
  }): Promise<{ balance: number; spent: number }> {
    return this.prisma.$transaction(async (tx) => {
      const profile = await tx.profile.findUnique({
        where: { id: userId },
      });

      if (!profile) {
        throw new NotFoundException(`Profile ${userId} not found`);
      }

      const newBalance = profile.credits;

      await tx.creditTransaction.create({
        data: {
          userId,
          type: CreditTransactionType.CAPTURE,
          amount,
          balanceAfter: newBalance,
          referenceType: "Generation",
          referenceId: generationId,
          reason: `Generation completed`,
        },
      });

      return { balance: newBalance, spent: amount };
    });
  }
}

