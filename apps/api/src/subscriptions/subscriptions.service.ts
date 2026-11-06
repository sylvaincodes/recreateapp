import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import type { SubscriptionStatus } from "@repo/shared";
import {
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
} from "@repo/shared";

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getAllPlans() {
    return this.prisma.subscriptionPlan.findMany({
      orderBy: { sortOrder: "asc" },
    });
  }

  async getPlanById(id: string) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id },
    });
    if (!plan) {
      throw new NotFoundException(`Plan ${id} not found`);
    }
    return plan;
  }

  async createPlan(dto: CreateSubscriptionPlanInput) {
    return this.prisma.subscriptionPlan.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description,
        priceCents: dto.priceCents,
        interval: dto.interval,
        intervalCount: dto.intervalCount,
        creditsPerMonth: dto.creditsPerMonth,
        features:
          dto.features === undefined || dto.features === null
            ? Prisma.JsonNull
            : (dto.features as Prisma.InputJsonValue),
        isActive: dto.isActive,
        isPublic: dto.isPublic,
        sortOrder: dto.sortOrder,
      },
    });
  }

  async updatePlan(id: string, dto: UpdateSubscriptionPlanInput) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id },
    });
    if (!plan) {
      throw new NotFoundException(`Plan ${id} not found`);
    }
    return this.prisma.subscriptionPlan.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.displayName !== undefined
          ? { displayName: dto.displayName }
          : {}),
        ...(dto.description !== undefined
          ? { description: dto.description }
          : {}),
        ...(dto.priceCents !== undefined ? { priceCents: dto.priceCents } : {}),
        ...(dto.interval !== undefined ? { interval: dto.interval } : {}),
        ...(dto.intervalCount !== undefined
          ? { intervalCount: dto.intervalCount }
          : {}),
        ...(dto.creditsPerMonth !== undefined
          ? { creditsPerMonth: dto.creditsPerMonth }
          : {}),
        ...(dto.features !== undefined
          ? {
              features:
                dto.features === null
                  ? Prisma.JsonNull
                  : (dto.features as Prisma.InputJsonValue),
            }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
  }

  async getActiveSubscription(userId: string) {
    const now = new Date();
    const subscription = await this.prisma.userSubscription.findFirst({
      where: {
        userId,
        status: "ACTIVE",
        currentPeriodStart: { lte: now },
        currentPeriodEnd: { gt: now },
      },
      include: { plan: true },
    });
    return subscription;
  }

  async hasPaidSubscriptionInGoodStanding(userId: string) {
    const now = new Date();
    const subscription = await this.prisma.userSubscription.findFirst({
      where: {
        userId,
        plan: { priceCents: { gt: 0 } },
        OR: [
          {
            status: "ACTIVE",
            currentPeriodStart: { lte: now },
            currentPeriodEnd: { gt: now },
          },
          { status: "PAST_DUE" },
        ],
      },
      select: { id: true },
    });

    return subscription !== null;
  }

  async updateSubscriptionStatus(
    providerCustomerId: string,
    providerSubscriptionId: string,
    status: SubscriptionStatus,
    currentPeriodStart?: Date,
    currentPeriodEnd?: Date,
    cancelAtPeriodEnd?: boolean,
  ) {
    const subscription = await this.prisma.userSubscription.findFirst({
      where: {
        OR: [{ providerSubscriptionId }, { providerCustomerId }],
      },
      orderBy: { createdAt: "desc" },
    });

    if (!subscription) {
      this.logger.warn(
        `No subscription found for Stripe customer ${providerCustomerId} / subscription ${providerSubscriptionId}`,
      );
      return null;
    }

    const resolvedCancelAtPeriodEnd =
      status === "CANCELED" ? false : cancelAtPeriodEnd;

    return this.prisma.userSubscription.update({
      where: { id: subscription.id },
      data: {
        status,
        providerCustomerId,
        providerSubscriptionId,
        ...(currentPeriodStart ? { currentPeriodStart } : {}),
        ...(currentPeriodEnd ? { currentPeriodEnd } : {}),
        ...(resolvedCancelAtPeriodEnd !== undefined
          ? { cancelAtPeriodEnd: resolvedCancelAtPeriodEnd }
          : {}),
      },
    });
  }

  async createSubscription({
    userId,
    planId,
    providerCustomerId,
    providerSubscriptionId,
    currentPeriodStart,
    currentPeriodEnd,
  }: {
    userId: string;
    planId: string;
    providerCustomerId?: string;
    providerSubscriptionId?: string;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
  }) {
    // Check if user already has an active subscription
    const existing = await this.getActiveSubscription(userId);
    if (existing) {
      throw new BadRequestException("User already has an active subscription");
    }

    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });
    if (!plan) {
      throw new NotFoundException(`Plan ${planId} not found`);
    }

    return this.prisma.$transaction(async (tx) => {
      const subscription = await tx.userSubscription.create({
        data: {
          userId,
          planId,
          status: "ACTIVE",
          currentPeriodStart,
          currentPeriodEnd,
          creditsGrantedThisPeriod: plan.creditsPerMonth,
          creditsUsedThisPeriod: 0,
          providerCustomerId: providerCustomerId ?? null,
          providerSubscriptionId: providerSubscriptionId ?? null,
        },
        include: { plan: true },
      });

      // Grant initial credits as a credit bucket
      if (plan.creditsPerMonth > 0) {
        await tx.creditBucket.create({
          data: {
            userId,
            type: "SUBSCRIPTION",
            initialAmount: plan.creditsPerMonth,
            remainingAmount: plan.creditsPerMonth,
            expiresAt: currentPeriodEnd,
            sourceType: "SUBSCRIPTION",
            sourceId: subscription.id,
            idempotencyKey: `subscription:${subscription.id}:credits:${currentPeriodStart.toISOString()}`,
          },
        });

        await tx.creditGrant.create({
          data: {
            userId,
            subscriptionId: subscription.id,
            credits: plan.creditsPerMonth,
            type: "SUBSCRIPTION",
            reason: `Initial credit grant for ${plan.displayName}`,
            expiresAt: currentPeriodEnd,
            idempotencyKey: `subscription:${subscription.id}:credits:${currentPeriodStart.toISOString()}`,
          },
        });
      }

      return subscription;
    });
  }

  async linkSubscription(
    userId: string,
    planId: string,
    providerCustomerId: string,
    providerSubscriptionId: string,
    currentPeriodStart: Date,
    currentPeriodEnd: Date,
  ) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });
    if (!plan) {
      throw new NotFoundException(`Plan ${planId} not found`);
    }

    // Check if a subscription already exists for this user
    const existing = await this.prisma.userSubscription.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      // Update existing subscription with provider IDs and current plan.
      return this.prisma.userSubscription.update({
        where: { id: existing.id },
        data: {
          planId: plan.id,
          status: "ACTIVE",
          cancelAtPeriodEnd: false,
          providerCustomerId,
          providerSubscriptionId,
          currentPeriodStart,
          currentPeriodEnd,
        },
      });
    }

    // Create new subscription record. Credits are granted by invoice.paid.
    return this.prisma.userSubscription.create({
      data: {
        userId,
        planId: plan.id,
        status: "ACTIVE",
        cancelAtPeriodEnd: false,
        currentPeriodStart,
        currentPeriodEnd,
        providerCustomerId,
        providerSubscriptionId,
        creditsGrantedThisPeriod: 0,
        creditsUsedThisPeriod: 0,
      },
    });
  }

  async grantMonthlyCredits(userId: string) {
    const subscription = await this.prisma.userSubscription.findFirst({
      where: {
        userId,
        status: "ACTIVE",
      },
      include: { plan: true },
      orderBy: { currentPeriodEnd: "desc" },
    });

    if (!subscription) {
      throw new NotFoundException(`No active subscription for user ${userId}`);
    }

    const now = new Date();
    const periodStart = new Date(subscription.currentPeriodStart);
    const periodEnd = new Date(subscription.currentPeriodEnd);

    // Check if already granted for this period
    const existingGrant = await this.prisma.creditGrant.findFirst({
      where: {
        userId,
        subscriptionId: subscription.id,
        idempotencyKey: `subscription:${subscription.id}:credits:${periodStart.toISOString()}`,
      },
    });

    if (existingGrant) {
      this.logger.log(
        `Credits already granted for subscription ${subscription.id} period ${periodStart.toISOString()}`,
      );
      return existingGrant;
    }

    return this.prisma.$transaction(async (tx) => {
      // Expire any remaining credits from previous period
      await tx.creditBucket.updateMany({
        where: {
          userId,
          type: "SUBSCRIPTION",
          remainingAmount: { gt: 0 },
        },
        data: {
          expiresAt: now,
        },
      });

      // Grant new credits
      const creditsToGrant = subscription.plan.creditsPerMonth;
      const bucket = await tx.creditBucket.create({
        data: {
          userId,
          type: "SUBSCRIPTION",
          initialAmount: creditsToGrant,
          remainingAmount: creditsToGrant,
          expiresAt: periodEnd,
          sourceType: "SUBSCRIPTION",
          sourceId: subscription.id,
          idempotencyKey: `subscription:${subscription.id}:credits:${periodStart.toISOString()}`,
        },
      });

      const grant = await tx.creditGrant.create({
        data: {
          userId,
          subscriptionId: subscription.id,
          bucketId: bucket.id,
          credits: creditsToGrant,
          type: "SUBSCRIPTION",
          reason: `Monthly credit grant for period ${periodStart.toISOString()}`,
          expiresAt: periodEnd,
          idempotencyKey: `subscription:${subscription.id}:credits:${periodStart.toISOString()}`,
        },
      });

      // Update subscription grant tracking
      await tx.userSubscription.update({
        where: { id: subscription.id },
        data: {
          creditsGrantedThisPeriod: {
            increment: creditsToGrant,
          },
          currentPeriodStart: periodStart,
          currentPeriodEnd: periodEnd,
        },
      });

      return grant;
    });
  }

  async grantSubscriptionCredits(
    userId: string,
    planId: string,
    periodStart: Date,
    periodEnd: Date,
    invoiceId: string,
    providerCustomerId?: string | null,
    providerSubscriptionId?: string | null,
  ) {
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });

    if (!plan || !plan.isActive) {
      throw new NotFoundException(`Plan ${planId} not found or not active`);
    }

    const idempotencyKey = `stripe:invoice:${invoiceId}`;
    const existingGrant = await this.prisma.creditGrant.findUnique({
      where: { idempotencyKey },
    });
    if (existingGrant) {
      this.logger.log(`Credits already granted for invoice ${invoiceId}`);
      return existingGrant;
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        // Find or create subscription for this user
        let subscription = await tx.userSubscription.findFirst({
          where: { userId },
          orderBy: { createdAt: "desc" },
        });

        if (!subscription) {
          subscription = await tx.userSubscription.create({
            data: {
              userId,
              planId,
              status: "ACTIVE",
              currentPeriodStart: periodStart,
              currentPeriodEnd: periodEnd,
              providerCustomerId: providerCustomerId ?? null,
              providerSubscriptionId: providerSubscriptionId ?? null,
              creditsGrantedThisPeriod: 0,
              creditsUsedThisPeriod: 0,
            },
          });
        } else {
          // Update plan, period, status, and provider linkage.
          await tx.userSubscription.update({
            where: { id: subscription.id },
            data: {
              planId,
              status: "ACTIVE",
              currentPeriodStart: periodStart,
              currentPeriodEnd: periodEnd,
              ...(providerCustomerId ? { providerCustomerId } : {}),
              ...(providerSubscriptionId ? { providerSubscriptionId } : {}),
            },
          });
        }

        // Calculate rollover: leftover plan credits roll over up to 2× monthly allowance.
        const maxCarryover = plan.creditsPerMonth * 2;
        const existingBuckets = await tx.creditBucket.findMany({
          where: {
            userId,
            type: "SUBSCRIPTION",
            remainingAmount: { gt: 0 },
          },
        });
        const totalRemaining = existingBuckets.reduce(
          (sum, bucket) => sum + bucket.remainingAmount,
          0,
        );
        const carryover = Math.min(totalRemaining, maxCarryover);
        const expiredCredits = totalRemaining - carryover;

        // Replace prior-period buckets with the new period bucket.
        await tx.creditBucket.updateMany({
          where: {
            userId,
            type: "SUBSCRIPTION",
            remainingAmount: { gt: 0 },
          },
          data: {
            remainingAmount: 0,
            expiresAt: periodStart,
          },
        });

        const creditsToGrant = plan.creditsPerMonth;
        const totalInitial = creditsToGrant + carryover;

        const bucket = await tx.creditBucket.create({
          data: {
            userId,
            type: "SUBSCRIPTION",
            initialAmount: totalInitial,
            remainingAmount: totalInitial,
            expiresAt: periodEnd,
            sourceType: "SUBSCRIPTION",
            sourceId: subscription.id,
            idempotencyKey,
          },
        });

        const grant = await tx.creditGrant.create({
          data: {
            userId,
            subscriptionId: subscription.id,
            bucketId: bucket.id,
            credits: totalInitial,
            type: "SUBSCRIPTION",
            reason: `Subscription credit grant for period ${periodStart.toISOString()}`,
            expiresAt: periodEnd,
            idempotencyKey,
          },
        });

        // Carryover is already counted in Profile.credits; only add the new
        // period allowance and remove any carryover above the cap.
        await tx.profile.update({
          where: { id: userId },
          data: {
            credits: {
              increment: creditsToGrant - expiredCredits,
            },
          },
        });

        await tx.userSubscription.update({
          where: { id: subscription.id },
          data: {
            creditsGrantedThisPeriod: {
              increment: creditsToGrant,
            },
          },
        });

        return grant;
      });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        const concurrentGrant = await this.prisma.creditGrant.findUnique({
          where: { idempotencyKey },
        });
        if (concurrentGrant) {
          this.logger.log(`Credits already granted for invoice ${invoiceId}`);
          return concurrentGrant;
        }
      }
      throw error;
    }
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return (error as { code?: string }).code === "P2002";
  }

  async getUserSubscription(userId: string) {
    return this.prisma.userSubscription.findFirst({
      where: { userId },
      include: { plan: true },
      orderBy: { createdAt: "desc" },
    });
  }
}
