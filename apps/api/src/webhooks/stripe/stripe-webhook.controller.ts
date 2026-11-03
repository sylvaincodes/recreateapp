import {
  Controller,
  Post,
  Body,
  UseGuards,
  RawBody,
  Req,
  Header,
  Logger,
  BadRequestException,
  Headers,
} from "@nestjs/common";
import { BillingProviderRegistryService } from "../../billing/billing-provider.registry.service.js";
import { BillingWebhookEventService } from "./billing-webhook-event.service.js";
import { SubscriptionsService } from "../../subscriptions/subscriptions.service.js";

@Controller("webhooks/stripe")
export class StripeWebhookController {
  private readonly logger = new Logger(StripeWebhookController.name);

  constructor(
    private readonly billingProviderRegistry: BillingProviderRegistryService,
    private readonly webhookEventService: BillingWebhookEventService,
    private readonly subscriptionsService: SubscriptionsService,
  ) {}

  @Post()
  async handleStripeWebhook(
    @Req() req: { rawBody: string },
    @Headers("stripe-signature") signature: string,
  ) {
    const provider = this.billingProviderRegistry.getProvider("STRIPE");

    // Check idempotency first - we need the event ID before processing
    // Stripe sends the event ID in the raw body
    let eventId: string;
    try {
      const parsed = JSON.parse(req.rawBody);
      eventId = parsed.id;
    } catch {
      throw new BadRequestException("Invalid webhook payload");
    }

    // Check if already processed
    const existing = await this.webhookEventService.findByEventId(
      "STRIPE",
      eventId,
    );
    if (existing) {
      this.logger.log(`Webhook event ${eventId} already processed`);
      return { received: true };
    }

    // Process the webhook event
    const internalEvent = await this.billingProviderRegistry
      .getProvider("STRIPE")
      .handleWebhook(req.rawBody, signature);

    // Mark as processed
    await this.webhookEventService.create({
      provider: "STRIPE",
      providerEventId: eventId,
      eventType: internalEvent.type,
      processedAt: new Date(),
    });

    // Dispatch based on event type
    switch (internalEvent.type) {
      case "subscription.created":
      case "subscription.updated":
        await this.handleSubscriptionEvent(internalEvent);
        break;
      case "subscription.deleted":
        await this.handleSubscriptionDeleted(internalEvent);
        break;
      case "subscription.payment_succeeded":
      case "subscription.payment_failed":
        await this.handleSubscriptionPayment(internalEvent);
        break;
      case "refund.succeeded":
      case "refund.failed":
        await this.handleRefund(internalEvent);
        break;
      default:
        this.logger.warn(
          `Unhandled webhook event type: ${internalEvent.type}`,
        );
    }

    return { received: true };
  }

  private async handleSubscriptionEvent(event: any) {
    this.logger.log(
      `Processing subscription event: ${event.type} for customer ${event.providerCustomerId}`,
    );
    // Subscription lifecycle is handled by checking Stripe customer ID
    // The actual subscription record is created when user completes checkout
    // This webhook just updates status if needed
  }

  private async handleSubscriptionDeleted(event: any) {
    this.logger.log(
      `Subscription deleted: ${event.providerSubscriptionId}`,
    );
    // Find subscription by providerSubscriptionId and mark as CANCELED
    // This would require a method on SubscriptionsService
  }

  private async handleSubscriptionPayment(event: any) {
    this.logger.log(
      `Payment ${event.type} for customer ${event.providerCustomerId}`,
    );
  }

  private async handleRefund(event: any) {
    this.logger.log(
      `Refund ${event.type} for payment ${event.providerPaymentId}`,
    );
  }
}
