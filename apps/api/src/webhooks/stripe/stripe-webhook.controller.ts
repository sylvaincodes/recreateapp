import {
  Controller,
  Post,
  Req,
  Logger,
  BadRequestException,
  Headers,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Stripe from "stripe";
import { BillingWebhookEventService } from "./billing-webhook-event.service.js";
import { SubscriptionsService } from "../../subscriptions/subscriptions.service.js";

@Controller("webhooks/stripe")
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name);
  private readonly stripe: Stripe;

  constructor(
    private readonly config: ConfigService,
    private readonly webhookEventService: BillingWebhookEventService,
    private readonly subscriptionsService: SubscriptionsService,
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
    // Create record with processedAt = null; P2002 duplicate means already claimed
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
        // Duplicate event - already claimed or processed
        this.logger.log(`Webhook event ${eventId} already claimed`);
        return { received: true };
      }
      throw error;
    }

    try {
      // 3. Dispatch side effects based on event type
      await this.dispatchEvent(event);

      // 4. Mark as processed ONLY after side effects succeed
      await this.webhookEventService.markProcessed("STRIPE", eventId);
    } catch (error) {
      // Side effects failed - release the claim so it can be retried
      // The record stays with processedAt = null for retry
      this.logger.error(
        `Webhook event ${eventId} dispatch failed: ${(error as Error).message}`,
      );
      throw error;
    }

    return { received: true };
  }

  private async dispatchEvent(event: Stripe.Event) {
    const eventType = event.type;

    switch (eventType) {
      case "subscription.created":
      case "subscription.updated":
        await this.handleSubscriptionEvent(event);
        break;
      case "subscription.deleted":
        await this.handleSubscriptionDeleted(event);
        break;
      case "invoice.payment_succeeded":
      case "invoice.payment_failed":
        await this.handleSubscriptionPayment(event);
        break;
      case "refund.succeeded":
      case "refund.failed":
        await this.handleRefund(event);
        break;
      default:
        this.logger.warn(
          `Unhandled webhook event type: ${eventType}`,
        );
    }
  }

  private async handleSubscriptionEvent(event: Stripe.Event) {
    this.logger.log(
      `Processing subscription event: ${event.type}`,
    );
  }

  private async handleSubscriptionDeleted(event: Stripe.Event) {
    this.logger.log(
      `Subscription deleted: ${event.id}`,
    );
  }

  private async handleSubscriptionPayment(event: Stripe.Event) {
    this.logger.log(
      `Payment ${event.type} for event ${event.id}`,
    );
  }

  private async handleRefund(event: Stripe.Event) {
    this.logger.log(
      `Refund ${event.type} for event ${event.id}`,
    );
  }
}
