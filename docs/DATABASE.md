# Database

Recreate uses PostgreSQL (Neon) with Prisma. The schema lives in
`apps/api/prisma/schema.prisma`. The API and worker share the same database.

## Connection model

- `DATABASE_URL` is the pooled connection used by Prisma Client at runtime.
- `DIRECT_URL` is the direct connection used by Prisma CLI for migrations.
- Runtime uses the Prisma Neon adapter; do not use the direct URL in long-running services
  unless you have a specific reason.

## Entity relationship diagram

```mermaid
erDiagram
    Profile ||--o{ Generation : creates
    Profile ||--o{ CreditTransaction : owns
    Profile ||--o{ UserSubscription : has
    Profile ||--o{ CreditBucket : owns
    Profile ||--o{ CreditGrant : receives
    Profile ||--o{ DailyFreeGeneration : tracks

    Model ||--o{ TemplateVersion : used_by
    Model ||--o{ ModelPrice : priced_by
    Model ||--o{ ModelMarkupOverride : overridden_by
    Model ||--o{ Generation : generates_with

    Category ||--o{ Template : categorizes
    Template ||--o{ TemplateVersion : versions
    Template ||--o{ Generation : originates
    TemplateVersion ||--o{ TemplateInput : defines
    TemplateVersion ||--o{ Generation : snapshot_of

    Asset ||--o{ Generation : output
    Asset ||--o{ TemplateVersion : poster
    Asset ||--o{ TemplateVersion : preview

    SubscriptionPlan ||--o{ UserSubscription : subscribed_as
    SubscriptionPlan ||--o{ BillingPrice : mapped_to
    UserSubscription ||--o{ CreditGrant : grants
    CreditBucket ||--o{ CreditGrant : backs
    CreditPack ||--o{ BillingPrice : mapped_to

    OutboxEvent }o--|| Generation : dispatches
```

Credit tiers are standalone definitions referenced by name from template versions. Audit
logs, upload sessions, and webhook events are standalone records.

## Model reference

### Identity and access

| Model | Purpose | Key fields |
| --- | --- | --- |
| `Profile` | Application user mapped to a Neon Auth subject | `authUserId` unique, `email`, `role`, `status`, `credits` cache |
| `AuditLog` | Append-only admin/system audit trail | `actor`, `action`, `entity`, `entityId`, `before`, `after` |

Roles: `USER`, `TEMPLATE_EDITOR`, `MODERATOR`, `SUPPORT`, `ADMIN`.
Statuses: `ACTIVE`, `SUSPENDED`, `BANNED`.

### Models and pricing

| Model | Purpose |
| --- | --- |
| `Model` | Provider model registry; unique on `(providerKey, modelId)` |
| `ModelPrice` | Append-only provider price rows dimensioned by resolution, audio, variant, and effective window |
| `PlatformPricingSettings` | Append-only credit conversion and default markup versions |
| `ModelMarkupOverride` | Append-only per-model markup overrides |
| `CreditTier` | Named legacy credit tier definitions |

`ModelPrice.pricePerUnitMicros` is micro-USD per billing unit. `pricingConfig` is
type-specific metadata and is not executed.

### Templates

| Model | Purpose |
| --- | --- |
| `Template` | Stable identity, slug, status, category, featured flag, published/draft pointers |
| `TemplateVersion` | Immutable snapshot of prompt, model, settings, inputs, assets, and pricing |
| `TemplateInput` | Dynamic input definitions for a version |
| `Category` | Admin-managed grouping |
| `Asset` | R2 object metadata for previews, posters, and outputs |
| `UploadSession` | Presigned upload tracking and expiry |

Template statuses: `DRAFT`, `TESTING`, `PUBLISHED`, `ARCHIVED`.
Version states: `DRAFT`, `PUBLISHED`, `ARCHIVED`.

Publishing sets `Template.publishedVersionId` and marks the version `PUBLISHED`. Editing a
published template creates a new draft version rather than mutating the published one.

### Generations

| Model | Purpose |
| --- | --- |
| `Generation` | Async generation job and pricing snapshot |
| `OutboxEvent` | Transactional outbox for QStash jobs |
| `Asset` | Output file metadata linked through `outputAssetId` |

Generation statuses: `QUEUED`, `SUBMITTING`, `AMBIGUOUS_SUBMISSION`, `PROCESSING`,
`FINALIZING`, `COMPLETED`, `FAILED`, `CANCELLED`.

List queries use composite indexes aligned with cursor pagination:
`Generation(userId, createdAt)`, `Generation(userId, status, createdAt)`,
`Generation(status, createdAt)`, and `Generation(createdAt, id)`. Templates use
`Template(status, createdAt)`, `Template(categoryId, createdAt)`, and
`Template(createdAt, id)`.

Important columns:

- `creditsReserved` - amount held at creation.
- `creditsSpent` - set on completion.
- `providerCostMicros`, `customerPriceMicros`, `creditsPerUsd`, `markupPercent` - immutable
  pricing snapshot fields.
- `pricingSnapshot` - full resolver output for audit.
- `providerRequestId` - unique provider job identifier.
- `idempotencyKey` - unique client-supplied key, when accepted.
- `attemptSubmitting`, `attemptPolling`, `attemptFinalizing` - retry counters.

### Credits and billing

| Model | Purpose |
| --- | --- |
| `CreditBucket` | Per-user credit allotment with type and optional expiry |
| `CreditGrant` | Audit record for grants; idempotent by `idempotencyKey` |
| `CreditTransaction` | Append-only ledger: reserve, capture, refund, adjust, grant, purchase |
| `DailyFreeGeneration` | Per-user UTC daily free-generation counter |
| `SubscriptionPlan` | Plan catalog |
| `UserSubscription` | User subscription state and current period |
| `CreditPack` | Purchasable credit bundle |
| `BillingPrice` | Provider price mapping for plans and packs |
| `BillingWebhookEvent` | Webhook idempotency record |

Bucket types: `SUBSCRIPTION`, `PURCHASE`.
Transaction types: `RESERVE`, `CAPTURE`, `REFUND`, `ADJUST`, `SUBSCRIPTION_GRANT`,
`PURCHASE`.
Subscription statuses: `ACTIVE`, `CANCELED`, `PAST_DUE`, `PAUSED`.

### Operations

| Model | Purpose |
| --- | --- |
| `UploadSession` | Tracks presigned upload lifecycle |
| `OutboxEvent` | Durable job queue state; unique on `(generationId, jobType)` |
| `BillingWebhookEvent` | Unique on `(provider, providerEventId)` |

## Invariants

1. **Ledger is append-only.** Never update or delete `CreditTransaction` rows.
2. **Pricing is snapshotted.** A generation keeps the price it was charged even if model
   prices or markup change.
3. **Credit bucket allocation order.** Subscription buckets first, earliest expiry first.
4. **Published template versions are immutable.** Create a new version to change one.
5. **Provider request IDs are unique.** Duplicate submissions must be reconciled through
   `AMBIGUOUS_SUBMISSION`.
6. **Outbox events are unique per generation and job type.**
7. **Webhook events are idempotent per provider event ID.**

## Migrations

Existing migration directories under `apps/api/prisma/migrations`:

- `20261031030325_init`
- `20261031224254_init_admin_tables`
- `202611021200_seed_categories`
- `202611021300_upload_session`
- `20261103001213_add_generation_and_credits`
- `20261103005816_add_worker_states_and_outbox`
- `20261103020622_add_poster_asset_relation`
- `20261103022012_add_preview_asset_relation`
- `20261103130000_flexible_model_pricing`
- `20261103140000_platform_pricing_settings`
- `20261103150000_billing_subscriptions`

Use:

```bash
pnpm --filter @repo/api prisma:migrate
```

For production, review SQL before applying and use your deployment migration step rather
than `prisma migrate dev`.

## Seeds

| Script | What it seeds |
| --- | --- |
| `prisma/seed.mjs` | Provider models and capabilities |
| `prisma/seed-categories.mjs` | Template categories |
| `prisma/seed-subscriptions.mjs` | Plans and credit packs |
| `prisma/seed-billing-prices.mjs` | Placeholder Stripe `BillingPrice` mappings |
| `prisma/seed-kling-o3-prices.mjs` | Model price examples |
| `prisma/setup-pricing-settings.mjs` | Initial platform pricing settings |

`prisma:seed` only runs `seed.mjs`. Run the others explicitly.

## Known data issues

- `Profile.credits` is a cached aggregate. Keep it consistent with the sum of bucket
  `remainingAmount` values. There is no automated reconciliation job.
- `Capture` transactions set `balanceAfter` to 0 in the worker path, which weakens ledger
  readability; the authoritative captured amount is still `amount`.
- `DailyFreeGeneration` is not written by any current code path.
- Some controllers pass the Neon Auth subject where the service expects `Profile.id`
  (see [API_REFERENCE.md](./API_REFERENCE.md)); this produces not-found errors rather than
  data corruption.

## Related documents

- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
