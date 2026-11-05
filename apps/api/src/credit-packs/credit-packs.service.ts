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

      await tx.profile.update({
        where: { id: userId },
        data: {
          credits: {
            increment: pack.credits,
          },
        },
      });

      return { bucket, grant, pack };
    });
  }

  async grantCreditsFromPackPurchase(
    userId: string,
    packId: string,
    checkoutSessionId: string,
    paymentIntentId?: string | null,
  ) {
    const pack = await this.prisma.creditPack.findUnique({
      where: { id: packId },
    });
    if (!pack) {
      throw new NotFoundException(`Credit pack ${packId} not found`);
    }
    if (!pack.isActive) {
      throw new BadRequestException(`Credit pack ${pack.name} is not active`);
    }

    const idempotencyKey = `stripe:checkout:${checkoutSessionId}`;
    const existingGrant = await this.prisma.creditGrant.findUnique({
      where: { idempotencyKey },
      include: { bucket: true },
    });
    if (existingGrant) {
      this.logger.log(
        `Credits already granted for checkout session ${checkoutSessionId}`,
      );
      return {
        bucket: existingGrant.bucket,
        grant: existingGrant,
        pack,
      };
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const bucket = await tx.creditBucket.create({
          data: {
            userId,
            type: "PURCHASE",
            initialAmount: pack.credits,
            remainingAmount: pack.credits,
            expiresAt: null,
            sourceType: "PURCHASE",
            sourceId: pack.id,
            idempotencyKey,
          },
        });

        const grant = await tx.creditGrant.create({
          data: {
            userId,
            bucketId: bucket.id,
            credits: pack.credits,
            type: "PURCHASE",
            reason: `Purchased credit pack: ${pack.name}`,
            referenceType: "STRIPE_CHECKOUT",
            referenceId: paymentIntentId ?? checkoutSessionId,
            idempotencyKey,
          },
        });

        await tx.profile.update({
          where: { id: userId },
          data: {
            credits: {
              increment: pack.credits,
            },
          },
        });

        return { bucket, grant, pack };
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        const concurrentGrant = await this.prisma.creditGrant.findUnique({
          where: { idempotencyKey },
          include: { bucket: true },
        });
        if (concurrentGrant) {
          this.logger.log(
            `Credits already granted for checkout session ${checkoutSessionId}`,
          );
          return {
            bucket: concurrentGrant.bucket,
            grant: concurrentGrant,
            pack,
          };
        }
      }
      throw error;
    }
  }

  async revokeCreditsFromStripeRefund({
    userId,
    paymentIntentId,
    refundId,
    totalRefundedCents,
    paymentAmountCents,
    reason,
  }: {
    userId: string;
    paymentIntentId: string;
    refundId: string;
    totalRefundedCents: number;
    paymentAmountCents: number;
    reason: string;
  }): Promise<{ revoked: number; outstanding: number; requested: number }> {
    const refundIdempotencyKey = `stripe:refund:${refundId}`;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const alreadyProcessed = await tx.creditGrant.findUnique({
          where: { idempotencyKey: refundIdempotencyKey },
        });
        if (alreadyProcessed) {
          return { revoked: 0, outstanding: 0, requested: 0 };
        }

        const originalGrant = await tx.creditGrant.findFirst({
          where: {
            userId,
            type: "PURCHASE",
            referenceId: paymentIntentId,
          },
          orderBy: { createdAt: "desc" },
        });

        if (!originalGrant || !originalGrant.bucketId) {
          this.logger.warn(
            `No original credit-pack grant found for payment intent ${paymentIntentId}`,
          );
          return { revoked: 0, outstanding: 0, requested: 0 };
        }

        const bucket = await tx.creditBucket.findUnique({
          where: { id: originalGrant.bucketId },
        });
        if (!bucket) {
          this.logger.warn(
            `No credit bucket found for grant ${originalGrant.id}`,
          );
          return { revoked: 0, outstanding: 0, requested: 0 };
        }

        const profile = await tx.profile.findUnique({
          where: { id: userId },
        });
        if (!profile) {
          throw new NotFoundException(`Profile ${userId} not found`);
        }

        const refundGrants = await tx.creditGrant.findMany({
          where: {
            userId,
            type: "REFUND",
            referenceType: "STRIPE_REFUND",
            referenceId: paymentIntentId,
          },
          select: { credits: true },
        });
        const alreadyRevoked = refundGrants.reduce(
          (sum, grant) => sum + Math.abs(grant.credits),
          0,
        );

        const targetCredits = this.calculateRefundTarget(
          originalGrant.credits,
          totalRefundedCents,
          paymentAmountCents,
        );
        const requested = Math.max(
          0,
          Math.min(originalGrant.credits, targetCredits) - alreadyRevoked,
        );
        const availableInBucket = Math.max(0, bucket.remainingAmount);
        const availableInProfile = Math.max(0, profile.credits);
        const revoked = Math.min(
          requested,
          availableInBucket,
          availableInProfile,
        );
        const outstanding = requested - revoked;
        const newBalance = profile.credits - revoked;

        if (revoked > 0) {
          await tx.creditBucket.update({
            where: { id: bucket.id },
            data: {
              remainingAmount: {
                decrement: revoked,
              },
            },
          });

          await tx.profile.update({
            where: { id: userId },
            data: {
              credits: {
                decrement: revoked,
              },
            },
          });
        }

        // This marker makes refund processing idempotent, including when
        // refund.created and refund.updated both report success.
        await tx.creditGrant.create({
          data: {
            userId,
            bucketId: bucket.id,
            credits: -revoked,
            type: "REFUND",
            reason,
            referenceType: "STRIPE_REFUND",
            referenceId: paymentIntentId,
            idempotencyKey: refundIdempotencyKey,
          },
        });

        await tx.creditTransaction.create({
          data: {
            userId,
            type: "REFUND",
            creditType: "PURCHASE",
            amount: -revoked,
            balanceAfter: newBalance,
            referenceType: "StripeRefund",
            referenceId: refundId,
            provider: "STRIPE",
            providerPaymentId: paymentIntentId,
            reason,
          },
        });

        await tx.auditLog.create({
          data: {
            actor: userId,
            action: "credits.refund",
            entity: "Profile",
            entityId: userId,
            after: {
              credits: newBalance,
              revoked,
              outstanding,
            },
          },
        });

        return { revoked, outstanding, requested };
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        const concurrentGrant = await this.prisma.creditGrant.findUnique({
          where: { idempotencyKey: refundIdempotencyKey },
        });
        if (concurrentGrant) {
          this.logger.log(
            `Refund ${refundId} was already processed by a concurrent webhook`,
          );
          return { revoked: 0, outstanding: 0, requested: 0 };
        }
      }
      throw error;
    }
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return (error as { code?: string }).code === "P2002";
  }

  private calculateRefundTarget(
    originalCredits: number,
    totalRefundedCents: number,
    paymentAmountCents: number,
  ): number {
    if (paymentAmountCents <= 0) {
      return originalCredits;
    }

    if (totalRefundedCents >= paymentAmountCents) {
      return originalCredits;
    }

    return Math.floor(
      (originalCredits * Math.max(0, totalRefundedCents)) / paymentAmountCents,
    );
  }
}
