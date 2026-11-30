# Billing and Credits

Recreate uses an internal credit economy backed by an append-only ledger. Stripe is the only
configured payment provider, but the Stripe lifecycle is not fully implemented.

## Core concepts

| Concept | Model | Meaning |
| --- | --- | --- |
| Cached balance | `Profile.credits` | Fast display value; must match bucket totals |
| Bucket | `CreditBucket` | Source of truth for available credits and expiry |
| Grant | `CreditGrant` | Auditable record of credits added, idempotent |
| Ledger | `CreditTransaction` | Append-only record of reserve, capture, refund, adjust, grant, purchase |
| Plan | `SubscriptionPlan` | Recurring product and monthly credit amount |
| Subscription | `UserSubscription` | A user's period, status, and provider identifiers |
| Pack | `CreditPack` | One-time credit bundle |
| Price mapping | `BillingPrice` | Internal product to Stripe Price ID |
| Webhook event | `BillingWebhookEvent` | Durable provider event idempotency |

## Generation cost inputs

Credits are charged from the resolved generation cost, not from the template's legacy credit
tier label. The authoritative inputs are:

| Input | Meaning |
| --- | --- |
| `ModelPrice.pricePerUnitMicros` | Provider price for one billing unit |
| `ModelPrice.billingBasis` | `OUTPUT`, `INPUT`, or `INPUT_AND_OUTPUT`; no `BOTH` alias |
| `ModelPrice.pricingConfig.rules` | Optional per-provider rules keyed by `hasReferenceVideo` |
| `TemplateVersion.durationSec` | Expected output duration |
| `TemplateVersion.referenceVideoDurationSec` | Reference/input duration for video-to-video models |
| `PlatformPricingSettings` | Credits-per-USD conversion and default markup |

`referenceVideoDurationSec` on the version is authoritative. A value in
`modelParams.referenceVideoDurationSec` is read only as a legacy fallback. See
[REFERENCE_VIDEOS.md](./REFERENCE_VIDEOS.md) for model-specific duration and format limits.

Before credits are reserved, the API resolves the pricing context from `sourceVideoField`,
`previewAssetId`, and the reference duration, then validates the reference metadata against
verified model limits. Invalid reference durations are rejected before any `RESERVE` ledger
rows are written.

## Bucket model

Each bucket has:

- `type`: `SUBSCRIPTION` or `PURCHASE`.
- `initialAmount` and `remainingAmount`.
- `expiresAt`: set for subscription credits, `null` for purchased credits.
- `sourceType` / `sourceId`: origin of the grant.
- `idempotencyKey`: unique key preventing duplicate grants.

Allocation order in `reserveCredits`:

1. Bucket type ascending. PostgreSQL orders the native enum by declaration order
   (`SUBSCRIPTION`, then `PURCHASE`), so subscription credits are used first.
2. `expiresAt` ascending, so expiring credits are used first.

> The inline comment says "alphabetically", which is the wrong reason, but the resulting
> order is the intended subscription-first behavior because the enum is declared
> `SUBSCRIPTION, PURCHASE`. Do not reorder the enum without checking this query.

## Ledger operations

### Reserve

`reserveCredits`:

1. Loads buckets with `remainingAmount > 0`.
2. Rejects if none exist or the total is insufficient.
3. Decrements each bucket and records one `RESERVE` row per allocation with a shared
   `allocationId`.
4. Decrements `Profile.credits`.
5. Writes an audit log.

### Capture

`captureCredits` records a `CAPTURE` row without changing the balance, because credits were
already removed at reservation. The worker path writes a capture row directly.

### Refund

`refundCredits` increments `Profile.credits` and writes a `REFUND` row. It does **not**
restore the original buckets. `refundCreditsToBuckets` exists to restore allocations by
`allocationId`, but the generation failure paths do not use it.

### Grant

`grantSubscriptionCredits` increments `Profile.credits` and writes a `SUBSCRIPTION_GRANT`
row. It does not create a bucket. The subscription service has its own grant logic that
creates buckets but does not update `Profile.credits`.

### Purchase

`purchaseCredits` increments `Profile.credits` and writes a `PURCHASE` row, with no bucket.
`CreditPacksService.purchase` creates a bucket and grant, with no `Profile.credits` update.

### Adjust

`adjustCredits` is the only operation that supports negative amounts and always writes an
`ADJUST` row and audit log.

## Cached balance consistency

The invariant is:

```text
Profile.credits == SUM(CreditBucket.remainingAmount for user)
```

Current code violates this in several paths:

- Subscription creation grants a bucket but does not increment `Profile.credits`.
- Monthly grants create a bucket but do not increment `Profile.credits`.
- Credit-pack purchases create a bucket but do not increment `Profile.credits`.
- Generation failure refunds increment `Profile.credits` but do not restore buckets.
- Direct `purchaseCredits` increments the profile with no bucket, so future reservations
  fail with "no credit buckets available".

Add a reconciliation job or make every grant/refund update both representations atomically.

## Subscription lifecycle

### Intended flow

```mermaid
sequenceDiagram
    participant U as User
    participant W as Web
    participant A as API
    participant S as Stripe
    participant D as DB

    U->>W: Choose plan
    W->>A: Create checkout session
    A->>S: checkout.sessions.create
    S-->>W: Redirect to Stripe
    U->>S: Pay
    S->>A: checkout.session.completed
    A->>D: Create UserSubscription + initial bucket
    S->>A: invoice.payment_succeeded
    A->>D: Grant monthly credits (idempotent)
    S->>A: customer.subscription.deleted
    A->>D: Mark subscription CANCELED
```

### Current flow

1. `StripeBillingProvider` can create customers, checkout sessions, cancel subscriptions,
   verify payments, refund, and verify webhook signatures.
2. `StripeWebhookController` verifies and records events idempotently.
3. Handlers for subscription created/updated/deleted, payment succeeded/failed, and refunds
   **only log**. They do not call `SubscriptionsService`.
4. `SubscriptionsService.createSubscription` exists and creates an initial bucket, but no
   controller or webhook calls it.
5. `grantMonthlyCredits` exists and is exposed as a user endpoint, but it is not driven by
   Stripe invoices and does not advance the billing period.

There is no user checkout endpoint, billing portal endpoint, or plan-listing endpoint.

## Stripe configuration

Create products and recurring/monthly prices in Stripe, then map them in `BillingPrice`:

| Internal product | `BillingPrice` fields |
| --- | --- |
| Pro Monthly | `planId`, `provider = STRIPE`, real `providerPriceId`, `amountCents = 999`, `interval = MONTH` |
| Pro Yearly | `planId`, `provider = STRIPE`, real `providerPriceId`, `amountCents = 9900`, `interval = YEAR` |
| Credit packs | `creditPackId`, real `providerPriceId`, `amountCents`, `interval = null` |

`seed-billing-prices.mjs` inserts placeholders. Replace them before enabling checkout.

Webhook endpoint: `POST /api/v1/webhooks/stripe`.

Recommended events:

- `checkout.session.completed`
- `invoice.payment_succeeded`
- `invoice.payment_failed`
- `customer.subscription.updated`
- `customer.subscription.deleted`
- `charge.succeeded`
- `charge.failed`
- `refund.succeeded`
- `refund.failed`

## Admin credit operations

`POST /api/v1/admin/credits/adjust` accepts a target `userId` (profile ID), positive or
negative `amount`, and `reason`. It is the safest way to correct balances while bucket
reconciliation is incomplete.

## Reconciliation queries

```sql
-- Compare cached balance to bucket total
SELECT p.id, p.email, p.credits,
       COALESCE(SUM(b."remainingAmount"), 0) AS bucket_total,
       p.credits - COALESCE(SUM(b."remainingAmount"), 0) AS drift
FROM "Profile" p
LEFT JOIN "CreditBucket" b ON b."userId" = p.id
GROUP BY p.id, p.email, p.credits
HAVING p.credits <> COALESCE(SUM(b."remainingAmount"), 0)
ORDER BY drift DESC;

-- Reservations without a matching capture/refund for a generation
SELECT g.id, g.status, g."creditsReserved", g."creditsSpent"
FROM "Generation" g
WHERE g.status IN ('FAILED', 'COMPLETED')
  AND g."creditsReserved" <> g."creditsSpent";

-- Subscription grants per period
SELECT "userId", "referenceId", amount, "createdAt"
FROM "CreditTransaction"
WHERE type = 'SUBSCRIPTION_GRANT'
ORDER BY "createdAt" DESC;
```

## Known billing gaps

1. No checkout endpoint or UI wiring.
2. Stripe webhook side effects are stubs.
3. No automatic monthly renewal or period advancement.
4. `Profile.credits` and bucket totals drift in multiple flows.
5. Bucket allocation priority differs from the code comment.
6. Refunds do not restore original bucket allocations.
7. Direct credit purchase endpoints grant credits without payment.
8. `POST /user/credit-packs/:packId/purchase` uses `req.user.id`, which the guard does not set.
9. Credit balance/ledger routes pass the auth subject instead of the profile ID.
10. No dunning, proration, tax, invoice, or billing-portal handling.

## Related documents

- [PLANS_AND_PRICING.md](./PLANS_AND_PRICING.md)
- [AI-MONETZATION.md](./AI-MONETZATION.md)
- [REFERENCE_VIDEOS.md](./REFERENCE_VIDEOS.md)
- [API_REFERENCE.md](./API_REFERENCE.md)
- [DATABASE.md](./DATABASE.md)
- [OPERATIONS_RUNBOOK.md](./OPERATIONS_RUNBOOK.md)
