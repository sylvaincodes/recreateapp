import { Injectable, Logger } from "@nestjs/common";
import Stripe from "stripe";
import {
  BillingProvider,
  BillingProviderName,
  InternalBillingEvent,
} from "./billing-provider.interface.js";

@Injectable()
export class StripeBillingProvider implements BillingProvider {
  readonly provider: BillingProviderName = "STRIPE";
  private readonly logger = new Logger(StripeBillingProvider.name);

  private stripe: Stripe;

  constructor() {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      throw new Error("STRIPE_SECRET_KEY is not configured");
    }
    this.stripe = new Stripe(secretKey, { apiVersion: "2026-10-28.endive" });
  }

  async createCustomer(email: string): Promise<{ providerCustomerId: string }> {
    const customer = await this.stripe.customers.create({ email });
    return { providerCustomerId: customer.id };
  }

  async createCheckoutSession(params: {
  providerCustomerId: string;
  priceId: string;
  successUrl: string;
  cancelUrl: string;
  mode: "subscription" | "payment";
  metadata?: Record<string, string>;
}): Promise<{ sessionId: string; sessionUrl: string }> {
  const session = await this.stripe.checkout.sessions.create({
    customer: params.providerCustomerId,
    line_items: [
      {
        price: params.priceId,
        quantity: 1,
      },
    ],
    mode: params.mode,
    success_url: params.successUrl,
    cancel_url: params.cancelUrl,
    ...(params.metadata ? { metadata: params.metadata } : {}),
    ...(params.metadata && params.mode === "payment"
      ? { payment_intent_data: { metadata: params.metadata } }
      : {}),
    ...(params.metadata && params.mode === "subscription"
      ? { subscription_data: { metadata: params.metadata } }
      : {}),
  });

  if (!session.url) {
    throw new Error(`Stripe session ${session.id} has no checkout URL`);
  }

  return {
    sessionId: session.id,
    sessionUrl: session.url,
  };
}

  async cancelSubscription(params: {
    providerSubscriptionId: string;
    cancelAtPeriodEnd: boolean;
  }) {
    const subscription = await this.stripe.subscriptions.update(
      params.providerSubscriptionId,
      {
        cancel_at_period_end: params.cancelAtPeriodEnd,
      },
    );

    return {
      canceled: subscription.cancel_at_period_end,
      endsAt: subscription.canceled_at
        ? new Date(subscription.canceled_at * 1000)
        : null,
    };
  }

  async verifyPayment(paymentId: string) {
    const paymentIntent = await this.stripe.paymentIntents.retrieve(paymentId);
    return {
      verified: paymentIntent.status === "succeeded",
      amountCents: paymentIntent.amount,
      status: paymentIntent.status,
    };
  }

  async createRefund(params: {
    providerPaymentId: string;
    amountCents?: number;
  }) {
    const refund = await this.stripe.refunds.create({
      payment_intent: params.providerPaymentId,
      amount: params.amountCents,
    });

    return {
      refundId: refund.id,
      status: refund.status ?? "unknown",
    };
  }

  async createPortalSession(params: {
    customerId: string;
    returnUrl: string;
  }): Promise<{ portalUrl: string }> {
    const session = await this.stripe.billingPortal.sessions.create({
      customer: params.customerId,
      return_url: params.returnUrl,
    });

    return {
      portalUrl: session.url,
    };
  }

  async handleWebhook(rawBody: string | Buffer, signature: string): Promise<InternalBillingEvent> {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      throw new Error("STRIPE_WEBHOOK_SECRET is not configured");
    }

    const event = this.stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);

    return this.mapStripeEvent(event);
  }

  private mapStripeEvent(event: Stripe.Event): InternalBillingEvent {
    const eventType = event.type as string;

    switch (eventType) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        return {
          type: "subscription.created",
          providerCustomerId: session.customer as string,
          providerSubscriptionId: session.subscription as string,
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
      }
      case "invoice.payment_succeeded": {
        const invoice = event.data.object as Stripe.Invoice;
        return {
          type: "subscription.payment_succeeded",
          providerCustomerId: invoice.customer as string,
          providerSubscriptionId: invoice.parent?.subscription_details?.subscription  as string,
          amountCents: invoice.amount_paid,
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
      }
      case "invoice.payment_failed": {
        const invoice = event.data.object as Stripe.Invoice;
        return {
          type: "subscription.payment_failed",
          providerCustomerId: invoice.customer as string,
           providerSubscriptionId: invoice.parent?.subscription_details?.subscription  as string,
          amountCents: invoice.amount_due,
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
      }
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        return {
          type: "subscription.deleted",
          providerCustomerId: subscription.customer as string,
          providerSubscriptionId: subscription.id,
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
      }
      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        return {
          type: "subscription.updated",
          providerCustomerId: subscription.customer as string,
          providerSubscriptionId: subscription.id,
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
      }
      case "charge.succeeded": {
        const charge = event.data.object as Stripe.Charge;
        return {
          type: "payment.succeeded",
          providerCustomerId: charge.customer as string,
          providerPaymentId: charge.id,
          amountCents: charge.amount,
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
      }
      case "charge.failed": {
        const charge = event.data.object as Stripe.Charge;
        return {
          type: "payment.failed",
          providerCustomerId: charge.customer as string,
          providerPaymentId: charge.id,
          amountCents: charge.amount,
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
      }
      case "refund.created":
      case "refund.updated":
      case "refund.failed": {
        const refund = event.data.object as Stripe.Refund;
        const charge =
          typeof refund.charge === "string" ? null : refund.charge;
        const failed =
          refund.status === "failed" || event.type === "refund.failed";

        return {
          type: failed ? "refund.failed" : "refund.succeeded",
          providerCustomerId:
            typeof charge?.customer === "string"
              ? charge.customer
              : charge?.customer?.id ?? "",
          providerPaymentId:
            typeof refund.charge === "string"
              ? refund.charge
              : refund.charge?.id ?? "",
          amountCents: refund.amount,
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
      }
      default:
        this.logger.warn(`Unhandled Stripe event type: ${eventType}`);
        return {
          type: "subscription.created",
          providerCustomerId: "",
          occurredAt: new Date(event.created * 1000),
          raw: event,
        };
    }
  }
}
