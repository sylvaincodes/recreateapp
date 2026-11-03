import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  CreateSubscriptionPlanInput,
  UpdateSubscriptionPlanInput,
  SubscriptionPlan,
  UserSubscription,
  SubscriptionStatus,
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
        features: dto.features ?? null,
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
        ...(dto.displayName !== undefined ? { displayName: dto.displayName } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.priceCents !== undefined ? { priceCents: dto.priceCents } : {}),
        ...(dto.interval !== undefined ? { interval: dto.interval } : {}),
        ...(dto.intervalCount !== undefined ? { intervalCount: dto.intervalCount } : {}),
        ...(dto.creditsPerMonth !== undefined ? { creditsPerMonth: dto.creditsPerMonth } : {}),
        ...(dto.features !== undefined ? { features: dto.features } : {}),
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
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: { lte: now },
        currentPeriodEnd: { gt: now },
      },
      include: { plan: true },
    });
    return subscription;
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
          status: SubscriptionStatus.ACTIVE,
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

  async grantMonthlyCredits(userId: string) {
    const subscription = await this.prisma.userSubscription.findFirst({
      where: {
        userId,
        status: SubscriptionStatus.ACTIVE,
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
        `Credits already granted for subscription ${subscription.id} period ${periodStart}`,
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

  async getUserSubscription(userId: string) {
    return this.prisma.userSubscription.findFirst({
      where: { userId },
      include: { plan: true },
      orderBy: { createdAt: "desc" },
    });
  }
}