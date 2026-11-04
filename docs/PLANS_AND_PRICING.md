# Plans and Pricing

This document describes the subscription and credit product model, the values currently
seeded in the database, how credits are consumed, and which parts are not implemented yet.

For provider-cost math and margin targets, see
[AI-Generation-Cost-Monetization.md](./AI-Generation-Cost-Monetization.md). For ledger
mechanics, see [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md).

## Plan catalog

Seeded by `apps/api/prisma/seed-subscriptions.mjs`:

| Plan | Internal name | Price | Interval | Credits per month | Notes |
| --- | --- | --- | --- | --- | --- |
| Free | `FREE` | $0 | None | 0 | 1 free generation/day on selected templates (marketing claim; see gaps) |
| Pro Monthly | `PRO_MONTHLY` | $9.99 | Month | 800 | All templates, premium models, watermark-free, priority queue |
| Pro Yearly | `PRO_YEARLY` | $99.00 | Year | 800 granted monthly | Annual discount; same Pro entitlements |

Seed values are defaults, not hard-coded truth. Plans are stored in `SubscriptionPlan`
and can be edited through `admin/subscription-plans`.

### Free tier claims

The seeded Free plan advertises:

- 1 free generation per day
- Access to selected free templates
- Limited low-cost models
- Standard queue
- Watermarked exports
- Basic generation settings

**Gap:** `DailyFreeGeneration` exists in the schema, but no API or worker path enforces a
daily free-generation limit. Watermarking and queue priority are also not implemented in
the generation pipeline.

### Pro tier claims

The seeded Pro plans advertise:

- Access to all free and paid templates
- Premium models
- Watermark-free exports
- Priority queue
- More generation settings
- Commercial usage rights
- Ability to purchase additional credits

Only credit grants and the credit-purchase data model exist today. Template access is
governed by each template version's `accessLevel` and `isFreeEligible`; there is no
subscription entitlement check in the generation path beyond credit balance.

## Credit packs

Seeded by the same script:

| Pack | Credits | Price | Effective rate |
| --- | --- | --- | --- |
| 100 Credits | 100 | $1.00 | $1.00 per 100 credits |
| 500 Credits | 500 | $5.00 | $1.00 per 100 credits |
| 1,000 Credits | 1,000 | $10.00 | $1.00 per 100 credits |
| 2,500 Credits | 2,500 | $25.00 | $1.00 per 100 credits |
| 5,000 Credits | 5,000 | $50.00 | $1.00 per 100 credits |

Credit packs are stored in `CreditPack`. User-facing endpoints are:

- `GET /api/v1/user/credit-packs` - list active packs
- `POST /api/v1/user/credit-packs/:packId/purchase` - record a credit purchase

**Gap:** the purchase endpoint does not create a Stripe checkout session or verify payment.
It records purchased credits directly. Do not expose it as a real payment flow until
Stripe checkout and webhook verification are implemented.

## Credit economy

### Conversion

- Platform default: `creditsPerUsd = 100` (100 credits per US dollar).
- Configurable through `PlatformPricingSettings`.
- Credits are integers. Money uses micro-USD for provider costs and cents for customer prices.

### Generation cost

For each generation, the API resolves a pricing snapshot:

1. Look up the version's model price by variant, resolution, audio, and duration.
2. Compute provider cost in micro-USD.
3. Apply platform markup or a model-specific `ModelMarkupOverride`.
4. Convert customer price to credits using `creditsPerUsd`.
5. Honor `TemplateVersion.creditCostOverride` when present.

The snapshot is stored on the generation (`pricingSnapshot`) so historical charges remain
auditable even after prices or settings change.

### Reserve, capture, refund

| Stage | Ledger event | Effect |
| --- | --- | --- |
| Generation created | `RESERVE` | Credits move from available balance to reserved |
| Generation completes | `CAPTURE` | Reserved credits are spent |
| Generation fails | `REFUND` | Reserved credits return to their original buckets |

Reservations allocate from expired-soonest buckets first, with subscription buckets before
purchase buckets. See [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md) for allocation order.

### Subscription credits

- Monthly grants are added with type `SUBSCRIPTION_GRANT`.
- Subscription credit buckets expire at the end of the billing period.
- Purchased credits do not expire.
- Grants are idempotent through unique idempotency keys.

**Gap:** `POST /api/v1/user/subscription/grant-monthly` exists and can grant credits, but it
is not driven automatically by Stripe invoices.

## Plan and price administration

### Plans

`admin/subscription-plans` supports list, get, create, and update. Fields include
`name`, `displayName`, `description`, `priceCents`, `interval`, `intervalCount`,
`creditsPerMonth`, `features`, `isActive`, `isPublic`, and `sortOrder`.

### Credit packs

`admin/credit-packs` supports list, get, create, and update. There is no delete endpoint;
deactivate packs with `isActive: false`.

### Platform pricing settings

`admin/pricing-settings` is versioned and append-only:

- `GET /current` - active settings
- `GET` - all versions
- `POST` - create a new version
- `PUT /:id` - update a version (normally the current one)

Creation requires `creditsPerUsd`, `defaultMarkupPercent`, `effectiveFrom`, and `createdBy`
(a profile UUID). The service rejects effective dates more than five minutes in the past and
clamps small clock skew to now.

### Model prices

`admin/prices` stores append-only, dimensioned prices per model. Each row has a
`pricingType`, `billingBasis`, optional resolution/audio dimensions, `pricePerUnitMicros`,
`variantKey`, and an effective window. The admin UI edits `pricePerUnitMicros` inline.

### Markup overrides

`admin/model-markup-overrides` provides optional per-model markup. If present and effective,
it overrides the platform default markup for that model.

## Stripe mapping

`BillingPrice` maps internal plans and packs to provider price IDs:

| Field | Meaning |
| --- | --- |
| `planId` | Subscription plan, when the price is a subscription |
| `creditPackId` | Credit pack, when the price is one-time |
| `provider` | Only `STRIPE` today |
| `providerPriceId` | Stripe Price ID |
| `amountCents` | Expected amount for verification |
| `interval` | Billing interval for subscriptions |
| `isActive` | Whether the mapping can be used |

`seed-billing-prices.mjs` creates **placeholder** price IDs
(`price_placeholder_*`, `price_pack_*`). Replace them with real Stripe Price IDs before
enabling checkout.

## Known inconsistencies

1. **Marketing page:** `apps/web/src/components/modules/marketing/Pricing.tsx` advertises
   `$9/mo` and "Unlimited AI generations". The seed catalog is `$9.99/mo` with
   800 credits/month. Treat the database as authoritative and fix the copy.
2. **Dashboard credits panel:** `apps/web/src/components/modules/dashboard/CreditsPanel.tsx`
   hardcodes plans/packs and has non-functional purchase actions. It should load from the
   plan and credit-pack APIs.
3. **Checkout:** there is no user-facing checkout endpoint. `StripeBillingProvider`
   can create checkout sessions, but no controller calls it for plans or packs.
4. **Webhook effects:** Stripe events are verified and recorded for idempotency, but
   subscription activation, cancellation, payment-failure handling, and refund handling are
   stubs that only log.
5. **Free-tier enforcement:** the daily free allowance, watermarking, and priority queue are
   not implemented.

## Related documents

- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
- [AI-Generation-Cost-Monetization.md](./AI-Generation-Cost-Monetization.md)
- [DATABASE.md](./DATABASE.md)
- [API_REFERENCE.md](./API_REFERENCE.md)
