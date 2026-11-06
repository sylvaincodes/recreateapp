import {
  BadRequestException,
  Controller,
  Headers,
  Logger,
  Post,
  Req,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { SubscriptionStatus } from "@repo/shared";
import Stripe from "stripe";
import { CreditPacksService } from "../../credit-packs/credit-packs.service.js";
import { PrismaService } from "../../prisma/prisma.service.js";
import { SubscriptionsService } from "../../subscriptions/subscriptions.service.js";
import { BillingWebhookEventService } from "./billing-webhook-event.service.js";

@Controller("webhooks/stripe")
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name);
  private readonly stripe: Stripe;

  constructor(
    private readonly config: ConfigService,
    private readonly webhookEventService: BillingWebhookEventService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly creditPacksService: CreditPacksService,
    private readonly prisma: PrismaService,
  ) {
    const secretKey = this.config.get<string>("STRIPE_SECRET_KEY");
    if (!secretKey) {
      throw new Error("STRIPE_SECRET_KEY is not configured");
    }
    this.stripe = new Stripe(secretKey, { apiVersion: "2026-10-28.endive" });
  }

  @Post()
  async handleStripeWebhook(
    @Req() req: { rawBody: Buffer },
    @Headers("stripe-signature") signature: string,
  ) {
    const webhookSecret = this.config.get<string>("STRIPE_WEBHOOK_SECRET");
    if (!webhookSecret) {
      this.logger.error("STRIPE_WEBHOOK_SECRET is not configured");
      throw new BadRequestException("Webhook not configured");
    }

    // 1. Verify signature FIRST, before parsing or dispatching
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(
        req.rawBody,
        signature,
        webhookSecret,
      );
    } catch (error) {
      this.logger.warn(
        `Stripe webhook signature verification failed: ${(error as Error).message}`,
      );
      throw new BadRequestException("Invalid webhook signature");
    }

    const eventId = event.id;

    // 2. Atomically claim the event (claim-before-process pattern)
    const existingEvent = await this.webhookEventService.findByEventId(
      "STRIPE",
      eventId,
    );

    if (existingEvent?.processedAt) {
      this.logger.log(`Webhook event ${eventId} already processed`);
      return { received: true };
    }

    if (!existingEvent) {
      try {
        await this.webhookEventService.create({
          provider: "STRIPE",
          providerEventId: eventId,
          eventType: event.type,
          processedAt: null,
        });
      } catch (error) {
        const prismaError = error as { code?: string };
        if (prismaError.code === "P2002") {
          // Another request claimed this event concurrently. Re-check whether
          // it completed while we were racing it.
          const claimed = await this.webhookEventService.findByEventId(
            "STRIPE",
            eventId,
          );
          if (claimed?.processedAt) {
            return { received: true };
          }
        } else {
          throw error;
        }
      }
    }

    try {
      // 3. Dispatch side effects based on event type
      await this.dispatchEvent(event);

      // 4. Mark as processed ONLY after side effects succeed
      await this.webhookEventService.markProcessed("STRIPE", eventId);
    } catch (error) {
      // Release the unprocessed claim so Stripe retries can process it again.
      await this.webhookEventService.release("STRIPE", eventId);
      this.logger.error(
        `Webhook event ${eventId} dispatch failed: ${(error as Error).message}`,
      );
      throw error;
    }

    return { received: true };
  }

  private async dispatchEvent(event: Stripe.Event) {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
        await this.handleSubscriptionEvent(event);
        break;
      case "customer.subscription.deleted":
        await this.handleSubscriptionDeleted(event);
        break;
      case "invoice.paid":
      case "invoice.payment_succeeded":
        await this.handleInvoicePaid(event);
        break;
      case "invoice.payment_failed":
        await this.handleInvoicePaymentFailed(event);
        break;
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await this.handleCheckoutSessionCompleted(event);
        break;
      case "refund.created":
      case "refund.updated":
        await this.handleRefund(event);
        break;
      default:
        this.logger.log(`Ignoring webhook event type: ${event.type}`);
    }
  }

  private async handleSubscriptionEvent(event: Stripe.Event) {
    const subscription = event.data.object as Stripe.Subscription;
    const providerCustomerId = this.getStripeId(subscription.customer);
    if (!providerCustomerId) {
      this.logger.warn(`Subscription ${subscription.id} has no customer`);
      return;
    }

    const period = this.getSubscriptionPeriod(subscription);
    await this.subscriptionsService.updateSubscriptionStatus(
      providerCustomerId,
      subscription.id,
      this.mapSubscriptionStatus(subscription.status),
      period.start,
      period.end,
      this.isCancelAtPeriodEnd(subscription, period.end),
    );
  }

  private async handleSubscriptionDeleted(event: Stripe.Event) {
    const subscription = event.data.object as Stripe.Subscription;
    const providerCustomerId = this.getStripeId(subscription.customer);
    if (!providerCustomerId) {
      this.logger.warn(`Subscription ${subscription.id} has no customer`);
      return;
    }

    await this.subscriptionsService.updateSubscriptionStatus(
      providerCustomerId,
      subscription.id,
      "CANCELED",
    );
  }

  private async handleInvoicePaymentFailed(event: Stripe.Event) {
    const invoice = event.data.object as Stripe.Invoice;
    const providerCustomerId = this.getStripeId(invoice.customer);
    const providerSubscriptionId = this.getStripeId(
      invoice.parent?.subscription_details?.subscription,
    );

    if (!providerCustomerId || !providerSubscriptionId) {
      this.logger.warn(`Invoice ${invoice.id} is not tied to a subscription`);
      return;
    }

    await this.subscriptionsService.updateSubscriptionStatus(
      providerCustomerId,
      providerSubscriptionId,
      "PAST_DUE",
    );
  }

  private async handleCheckoutSessionCompleted(event: Stripe.Event) {
    const session = event.data.object as Stripe.Checkout.Session;
    const providerCustomerId = this.getStripeId(session.customer);
    if (!providerCustomerId) {
      this.logger.warn(`Checkout session ${session.id} has no customer`);
      return;
    }

    const customer = await this.prisma.customer.findFirst({
      where: { externalCustomerId: providerCustomerId },
    });
    if (!customer) {
      this.logger.warn(
        `No customer found for Stripe customer ID: ${providerCustomerId}`,
      );
      return;
    }

    const metadata = session.metadata ?? {};
    const metadataUserId = metadata.userId;
    if (metadataUserId && metadataUserId !== customer.userId) {
      this.logger.error(
        `Checkout session ${session.id} user mismatch: metadata=${metadataUserId} customer=${customer.userId}`,
      );
      return;
    }

    if (session.mode === "payment") {
      if (session.payment_status !== "paid") {
        this.logger.log(
          `Checkout session ${session.id} payment status: ${session.payment_status}, waiting`,
        );
        return;
      }

      const creditPackId = metadata.creditPackId;
      if (!creditPackId) {
        this.logger.warn(
          `Checkout session ${session.id} has no creditPackId metadata`,
        );
        return;
      }

      await this.creditPacksService.grantCreditsFromPackPurchase(
        customer.userId,
        creditPackId,
        session.id,
        this.getStripeId(session.payment_intent),
      );
      return;
    }

    if (session.mode === "subscription") {
      await this.handleSubscriptionCheckoutCompleted(
        session,
        customer.userId,
        providerCustomerId,
      );
    }
  }

  private async handleSubscriptionCheckoutCompleted(
    session: Stripe.Checkout.Session,
    userId: string,
    providerCustomerId: string,
  ) {
    const providerSubscriptionId = this.getStripeId(session.subscription);
    if (!providerSubscriptionId) {
      this.logger.warn(
        `Subscription checkout session ${session.id} has no subscription`,
      );
      return;
    }

    const subscription = await this.stripe.subscriptions.retrieve(
      providerSubscriptionId,
      { expand: ["items.data.price"] },
    );
    const item = subscription.items.data[0];
    const priceId = this.getStripeId(item?.price);
    if (!priceId) {
      this.logger.warn(
        `Subscription ${providerSubscriptionId} has no price on its first item`,
      );
      return;
    }

    const billingPrice = await this.prisma.billingPrice.findFirst({
      where: {
        providerPriceId: priceId,
        isActive: true,
      },
      include: { plan: true },
    });
    if (!billingPrice?.plan) {
      this.logger.warn(`No BillingPrice found for Stripe price ID: ${priceId}`);
      return;
    }

    const period = this.getSubscriptionPeriod(subscription);
    await this.subscriptionsService.linkSubscription(
      userId,
      billingPrice.plan.id,
      providerCustomerId,
      providerSubscriptionId,
      period.start ?? new Date(),
      period.end ?? new Date(),
    );
  }

  private async handleRefund(event: Stripe.Event) {
    const refund = event.data.object as Stripe.Refund;

    // Refund events can arrive while a refund is still pending. Always check
    // the current state and wait for refund.updated when it is not final yet.
    const currentRefund = await this.stripe.refunds.retrieve(refund.id);
    if (currentRefund.status !== "succeeded") {
      this.logger.log(
        `Refund ${currentRefund.id} status: ${currentRefund.status}, skipping`,
      );
      return;
    }

    const chargeId = this.getStripeId(currentRefund.charge);
    const charge = chargeId
      ? await this.stripe.charges.retrieve(chargeId)
      : null;

    const paymentIntentId =
      this.getStripeId(currentRefund.payment_intent) ??
      this.getStripeId(charge?.payment_intent);
    if (!paymentIntentId) {
      this.logger.warn(`Refund ${currentRefund.id} has no payment intent`);
      return;
    }

    const paymentIntent =
      await this.stripe.paymentIntents.retrieve(paymentIntentId);

    let userId: string | undefined = paymentIntent.metadata?.userId;
    if (!userId) {
      const customerId = this.getStripeId(charge?.customer);
      if (customerId) {
        const customer = await this.prisma.customer.findFirst({
          where: { externalCustomerId: customerId },
        });
        userId = customer?.userId;
      }
    }

    if (!userId) {
      this.logger.warn(
        `Could not resolve user for refund ${currentRefund.id} (payment intent ${paymentIntentId})`,
      );
      return;
    }

    const paymentAmountCents =
      charge?.amount ?? paymentIntent.amount_received ?? paymentIntent.amount;
    const totalRefundedCents =
      charge?.amount_refunded ?? currentRefund.amount;

    const result =
      await this.creditPacksService.revokeCreditsFromStripeRefund({
        userId,
        paymentIntentId,
        refundId: currentRefund.id,
        totalRefundedCents,
        paymentAmountCents,
        reason: `Refunded credit purchase: ${currentRefund.id}`,
      });

    if (result.outstanding > 0) {
      this.logger.warn(
        `Refund ${currentRefund.id} left ${result.outstanding} credits unrevoked because the bucket or balance no longer had them`,
      );
    }
  }

  private async handleInvoicePaid(event: Stripe.Event) {
    const invoice = event.data.object as Stripe.Invoice;

    if (invoice.status !== "paid") {
      this.logger.log(`Invoice ${invoice.id} is not paid, skipping`);
      return;
    }

    // Only grant credits for subscription creation or renewal cycle,
    // not for mid-cycle plan changes.
    if (
      invoice.billing_reason !== "subscription_create" &&
      invoice.billing_reason !== "subscription_cycle"
    ) {
      this.logger.log(
        `Invoice ${invoice.id} billing reason: ${invoice.billing_reason}, skipping credit grant`,
      );
      return;
    }

    // Fetch line items from Stripe BEFORE any database transaction.
    const invoiceWithLines = await this.stripe.invoices.retrieve(invoice.id, {
      expand: ["lines.data"],
    });

    const lineItems = invoiceWithLines.lines?.data ?? [];
    const invoiceCustomerId = this.getStripeId(invoice.customer);
    const providerSubscriptionId = this.getStripeId(
      invoice.parent?.subscription_details?.subscription,
    );

    if (!invoiceCustomerId) {
      this.logger.warn(`Invoice ${invoice.id} has no customer`);
      return;
    }

    const customer = await this.prisma.customer.findFirst({
      where: { externalCustomerId: invoiceCustomerId },
    });
    if (!customer) {
      this.logger.warn(
        `No customer found for Stripe customer ID: ${invoiceCustomerId}`,
      );
      return;
    }

    const periodStart = new Date(invoice.period_start * 1000);
    const periodEnd = new Date(invoice.period_end * 1000);

    for (const lineItem of lineItems) {
      const priceId = this.getStripeId(
        lineItem.pricing?.price_details?.price ?? null,
      );
      if (!priceId) continue;

      const billingPrice = await this.prisma.billingPrice.findFirst({
        where: {
          providerPriceId: priceId,
          isActive: true,
        },
        include: { plan: true },
      });

      if (!billingPrice?.plan) continue;

      await this.subscriptionsService.grantSubscriptionCredits(
        customer.userId,
        billingPrice.plan.id,
        periodStart,
        periodEnd,
        invoice.id,
        invoiceCustomerId,
        providerSubscriptionId,
      );
      return;
    }

    this.logger.warn(`Invoice ${invoice.id} has no matching plan line item`);
  }

  private isCancelAtPeriodEnd(
    subscription: Stripe.Subscription,
    periodEnd?: Date,
  ): boolean {
    if (subscription.status === "canceled") return false;
    if (subscription.cancel_at_period_end) return true;
    if (subscription.cancel_at === null) return false;
    if (!periodEnd) return true;

    // Stripe API 2026-10-28.endive expresses portal period-end cancellations
    // through cancel_at while cancel_at_period_end stays false.
    return (
      Math.abs(subscription.cancel_at * 1000 - periodEnd.getTime()) <= 60_000
    );
  }

  private getSubscriptionPeriod(subscription: Stripe.Subscription): {
    start?: Date;
    end?: Date;
  } {
    const item = subscription.items.data[0];
    if (!item) return {};

    return {
      start: new Date(item.current_period_start * 1000),
      end: new Date(item.current_period_end * 1000),
    };
  }

  private mapSubscriptionStatus(status: string): SubscriptionStatus {
    switch (status) {
      case "active":
      case "trialing":
        return "ACTIVE";
      case "past_due":
      case "unpaid":
      case "incomplete":
      case "incomplete_expired":
        return "PAST_DUE";
      case "canceled":
        return "CANCELED";
      case "paused":
        return "PAUSED";
      default:
        return "ACTIVE";
    }
  }

  private getStripeId(
    value: string | { id: string } | null | undefined,
  ): string | null {
    if (!value) return null;
    return typeof value === "string" ? value : value.id;
  }
}
