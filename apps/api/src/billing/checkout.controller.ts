import {
  Controller,
  Post,
  Body,
  UseGuards,
  Req,
  Logger,
  BadRequestException,
  ForbiddenException,
} from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { BillingProviderRegistryService } from "./billing-provider.registry.service.js";
import { z } from "zod";

const createCheckoutSessionRequestSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("subscription"),
    planId: z.string().uuid("Invalid plan ID format"),
  }),
  z.object({
    type: z.literal("credit-pack"),
    creditPackId: z.string().uuid("Invalid credit pack ID format"),
  }),
]);

type CreateCheckoutSessionInput = z.infer<typeof createCheckoutSessionRequestSchema>;

@Controller("billing/checkout")
@UseGuards(AuthGuard)
export class CheckoutController {
  private readonly logger = new Logger(CheckoutController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly billingProviderRegistry: BillingProviderRegistryService,
  ) {}

  @Post()
  async createCheckoutSession(
    @Req()
    req: {
      profile: { id: string; email: string; status?: string };
      emailVerified?: boolean;
    },
    @Body(new ZodValidationPipe(createCheckoutSessionRequestSchema)) dto: CreateCheckoutSessionInput,
  ) {
    const userId = req.profile.id;
    const email = req.profile.email;
    const emailVerified = req.emailVerified;
    const status = req.profile.status;

    // Require verified email
    if (emailVerified !== true) {
      throw new ForbiddenException("Email verification required");
    }

    // Require active account
    if (status !== "ACTIVE") {
      throw new ForbiddenException("Account is not active");
    }

    if (dto.type === "subscription") {
      return this.createSubscriptionCheckout(userId, email, dto.planId);
    }

    return this.createCreditPackCheckout(userId, email, dto.creditPackId);
  }

  private async createSubscriptionCheckout(
    userId: string,
    email: string,
    planId: string,
  ) {
    // Look up plan
    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { id: planId },
    });

    if (!plan || !plan.isActive || !plan.isPublic) {
      throw new BadRequestException("Plan not found or not available");
    }

    // Reject price 0 (Free plan never uses Stripe)
    if (plan.priceCents <= 0) {
      throw new BadRequestException("This plan cannot be purchased via Stripe");
    }

    // Reject if user already has an active or past-due subscription
    const existingSubscription = await this.prisma.userSubscription.findFirst({
      where: {
        userId,
        status: { in: ["ACTIVE", "PAST_DUE"] },
      },
    });

    if (existingSubscription) {
      throw new ForbiddenException("You already have an active subscription");
    }

    // Find or create Stripe customer
    const customer = await this.findOrCreateCustomer(userId, email);

    // Look up the billing price for this plan
    const billingPrice = await this.prisma.billingPrice.findFirst({
      where: { planId: plan.id, isActive: true },
    });

    if (!billingPrice || !billingPrice.providerPriceId) {
      throw new BadRequestException("No active Stripe price for this plan");
    }

    // Build success/cancel URLs server-side
    const webOrigin = process.env.WEB_ORIGIN;
    if (!webOrigin) {
      throw new BadRequestException("Web origin not configured");
    }

    const successUrl = `${webOrigin}/dashboard/credits?checkout=success`;
    const cancelUrl = `${webOrigin}/dashboard/credits?checkout=canceled`;

    const billingProvider = this.billingProviderRegistry.getProvider("STRIPE");

    const result = await billingProvider.createCheckoutSession({
      providerCustomerId: customer.externalCustomerId,
      priceId: billingPrice.providerPriceId,
      successUrl,
      cancelUrl,
      mode: "subscription",
      metadata: {
        userId,
        type: "subscription",
        planId: plan.id,
      },
    });

    return {
      sessionId: result.sessionId,
      sessionUrl: result.sessionUrl,
    };
  }

  private async createCreditPackCheckout(
    userId: string,
    email: string,
    creditPackId: string,
  ) {
    // Look up credit pack
    const creditPack = await this.prisma.creditPack.findUnique({
      where: { id: creditPackId },
    });

    if (!creditPack || !creditPack.isActive) {
      throw new BadRequestException("Credit pack not found or not available");
    }

    // Reject price 0
    if (creditPack.priceCents <= 0) {
      throw new BadRequestException("This credit pack cannot be purchased via Stripe");
    }

    // Find or create Stripe customer
    const customer = await this.findOrCreateCustomer(userId, email);

    // Look up the billing price for this credit pack
    const billingPrice = await this.prisma.billingPrice.findFirst({
      where: { creditPackId: creditPack.id, isActive: true },
    });

    if (!billingPrice || !billingPrice.providerPriceId) {
      throw new BadRequestException("No active Stripe price for this credit pack");
    }

    // Build success/cancel URLs server-side
    const webOrigin = process.env.WEB_ORIGIN;
    if (!webOrigin) {
      throw new BadRequestException("Web origin not configured");
    }

    const successUrl = `${webOrigin}/dashboard/credits?checkout=success`;
    const cancelUrl = `${webOrigin}/dashboard/credits?checkout=canceled`;

    const billingProvider = this.billingProviderRegistry.getProvider("STRIPE");

    const result = await billingProvider.createCheckoutSession({
      providerCustomerId: customer.externalCustomerId,
      priceId: billingPrice.providerPriceId,
      successUrl,
      cancelUrl,
      mode: "payment",
      metadata: {
        userId,
        type: "credit-pack",
        creditPackId: creditPack.id,
      },
    });

    return {
      sessionId: result.sessionId,
      sessionUrl: result.sessionUrl,
    };
  }

  private async findOrCreateCustomer(userId: string, email: string) {
    // Look up existing customer
    let customer = await this.prisma.customer.findUnique({
      where: { userId },
    });

    if (customer) {
      return customer;
    }

    // Create Stripe customer
    const billingProvider = this.billingProviderRegistry.getProvider("STRIPE");
    const result = await billingProvider.createCustomer(email);

    // Store in our customer table
    customer = await this.prisma.customer.create({
      data: {
        userId,
        provider: "STRIPE",
        externalCustomerId: result.providerCustomerId,
      },
    });

    return customer;
  }
}
