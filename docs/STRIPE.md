# Stripe Integration

Stripe is Recreate's configured payment provider. This document describes the
Stripe resources, webhook lifecycle, test-mode setup, and local development flow.

## Stripe resources

Create the following in Stripe Test mode and map them in `BillingPrice`:

| Internal product | Stripe type | Price ID purpose | Interval | Amount |
| --- | --- | --- | --- | --- |
| Pro Monthly | Recurring price | `providerPriceId` | month | `amountCents` |
| Pro Yearly | Recurring price | `providerPriceId` | year | `amountCents` |
| Credit packs | One-time price | `providerPriceId` | null | `amountCents` |

`apps/api/prisma/seed-billing-prices.mjs` inserts placeholders. Replace them with real
Stripe Price IDs before enabling checkout.

## Webhook endpoint

`POST /api/v1/webhooks/stripe`

The `StripeWebhookController` verifies and records events idempotently using
`BillingWebhookEvent`. Enable these events in the Stripe dashboard:

- `checkout.session.completed`
- `invoice.payment_succeeded`
- `invoice.payment_failed`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `charge.succeeded`
- `charge.failed`
- `refund.succeeded`
- `refund.failed`

## Current implementation state

| Capability | Status |
| --- | --- |
| `StripeBillingProvider.createCustomer` | Implemented |
| `StripeBillingProvider.createCheckoutSession` | Implemented |
| `StripeBillingProvider.cancelSubscription` | Implemented |
| `StripeBillingProvider.verifyPayment` | Implemented |
| `StripeBillingProvider.refund` | Implemented |
| `StripeWebhookController.verifySignature` | Implemented |
| `SubscriptionsService.createSubscription` | Implemented, but not called by any controller |
| `SubscriptionsService.grantSubscriptionCredits` | Implemented, but not driven by Stripe invoices |
| User checkout endpoint | Not implemented |
| Billing portal endpoint | Not implemented |
| Plan-listing endpoint | Not implemented |
| Automatic monthly renewal / period advancement | Not implemented |

Webhook handlers for subscription created/updated/deleted, payment succeeded/failed,
and refunds **only log** the event. They do not call `SubscriptionsService` yet.

## Local development with Stripe

### Prerequisites

Install the Stripe CLI:

- macOS: `brew install stripe/stripe-cli/stripe`
- Windows: use the Stripe CLI installer or Scoop
- Linux: `apt` / `yum` package or the standalone binary

### Login and forward events

Log into Stripe test mode from the project root:

```powershell
stripe login
```

This writes `~/.stripe/config.toml` with your test-mode secret key.

Forward Stripe events to your local API. From a terminal in the project root:

```powershell
stripe listen --forward-connect-to http://localhost:4000/api/v1/webhooks/stripe
```

The CLI prints a webhook signing secret beginning with `whsec_`. Copy it into
`apps/api/.env`:

```ini
STRIPE_WEBHOOK_SECRET=whsec_your_test_mode_signing_secret
STRIPE_SECRET_KEY=sk_test_...
```

Restart the API after changing `.env`.

### Test checkout flow

Because there is no checkout endpoint yet, simulate the completed flow manually:

1. In the Stripe dashboard (test mode), create a checkout session or use the CLI:

   ```powershell
   stripe checkout sessions create \
     --payment-method-types=card \
     --line-items="price=price_1R...,quantity=1" \
     --mode=payment \
     --success-url="http://localhost:3000/success" \
     --cancel-url="http://localhost:3000/cancel"
   ```

2. Visit the returned checkout URL in a browser and complete payment with a test card.
3. The Stripe CLI forwards `checkout.session.completed` to your local webhook.
4. Inspect the API logs for the recorded `BillingWebhookEvent`.

### Test webhook duplication

Send the same event payload twice to verify idempotency:

```powershell
stripe trigger checkout.session.completed
```

The controller should record the event once and ignore the duplicate.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Yes | Stripe test/live secret key |
| `STRIPE_WEBHOOK_SECRET` | For webhooks | Stripe webhook signing secret (`whsec_...`) |

## Security

- Never commit real Stripe keys. Use placeholders in docs and `.env.example`.
- Rotate any key that has appeared in a committed file or shared document.
- Webhook signature verification must pass before any state mutation.

## Related documents

- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
- [ENVIRONMENT.md](./ENVIRONMENT.md)
- [API_REFERENCE.md](./API_REFERENCE.md)

## Testing

1- stripe login

2- stripe listen --forward-to localhost:4000/api/v1/webhooks/stripe --events "checkout.session.completed,checkout.session.async_payment_succeeded,invoice.paid,invoice.payment_succeeded,invoice.payment_failed,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,refund.created,refund.updated"
