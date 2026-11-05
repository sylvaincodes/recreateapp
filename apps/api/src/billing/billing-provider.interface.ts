/**
 * Provider-agnostic billing interface.
 *
 * All payment provider logic lives inside adapters implementing this interface.
 * Application services consume normalized InternalBillingEvent objects only.
 * Stripe-specific types never leak outside the Stripe adapter.
 */

export type BillingProviderName = "STRIPE";

export interface BillingProvider {
  readonly provider: BillingProviderName;

  // Customer management
  createCustomer(email: string): Promise<{ providerCustomerId: string }>;

  // Checkout
  createCheckoutSession(params: {
    providerCustomerId: string;
    priceId: string; // provider's price ID
    successUrl: string;
    cancelUrl: string;
    mode: "subscription" | "payment";
    metadata?: Record<string, string>;
  }): Promise<{ sessionId: string; sessionUrl: string | null }>;

  // Subscription lifecycle
  cancelSubscription(params: {
    providerSubscriptionId: string;
    cancelAtPeriodEnd: boolean;
  }): Promise<{ canceled: boolean; endsAt: Date | null }>;

  // Payment verification
  verifyPayment(paymentId: string): Promise<{
    verified: boolean;
    amountCents: number;
    status: string;
  }>;

  // Portal
  createPortalSession(params: {
    customerId: string;
    returnUrl: string;
  }): Promise<{ portalUrl: string }>;

  // Refund
  createRefund(params: {
    providerPaymentId: string;
    amountCents?: number;
  }): Promise<{ refundId: string; status: string }>;

  // Webhook normalization - converts provider webhook to internal event
  handleWebhook(rawBody: string | Buffer, signature: string): Promise<InternalBillingEvent>;
}

export interface InternalBillingEvent {
  type:
    | "subscription.created"
    | "subscription.updated"
    | "subscription.deleted"
    | "subscription.payment_succeeded"
    | "subscription.payment_failed"
    | "payment.succeeded"
    | "payment.failed"
    | "refund.succeeded"
    | "refund.failed";
  providerCustomerId: string;
  providerSubscriptionId?: string;
  providerPaymentId?: string;
  amountCents?: number;
  occurredAt: Date;
  raw: Record<string, any>; // provider-specific payload, never leaves adapter
}