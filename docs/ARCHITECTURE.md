# Architecture

## System context

Recreate is a template-first AI video SaaS. The web app talks to a NestJS API. The API owns
authentication, pricing, credits, templates, and generation creation. A separate worker
performs provider operations so long-running video jobs do not block HTTP requests.
PostgreSQL (Neon) is the system of record. Cloudflare R2 stores media. Upstash QStash
delivers asynchronous jobs and provider webhooks.

```mermaid
flowchart LR
    User[Browser] -->|HTTPS + JWT| Web[Next.js web]
    Web -->|REST /api/v1| API[NestJS API]
    Web -->|Auth| NeonAuth[Neon Auth]
    API -->|Verify JWT| NeonAuth
    API -->|Prisma| DB[(Neon PostgreSQL)]
    API -->|Presign / read| R2[(Cloudflare R2)]
    API -->|Checkout + webhooks| Stripe[Stripe]
    API -->|Transactional outbox| DB
    Worker[NestJS worker] -->|Poll outbox| DB
    Worker -->|Publish jobs| QStash[Upstash QStash]
    QStash -->|Signed webhook| Worker
    Worker -->|Submit / poll| FAL[fal.ai]
    FAL -->|Signed webhook| Worker
    Worker -->|Download + upload| R2
    Stripe -->|Signed webhook| API
```

## Monorepo layout

```text
apps/
  api/       NestJS HTTP API
  web/       Next.js App Router frontend
  worker/    NestJS background worker
packages/
  shared/    Zod schemas, shared types, pricing and placeholder utilities
docs/        Product and engineering documentation
```

Turborepo orchestrates `dev`, `build`, `lint`, and `test`. `pnpm-workspace.yaml` defines the
workspace; shared code is imported as `@repo/shared`.

## Service responsibilities

### Web (`apps/web`)

- Marketing routes under the `(marketing)` group.
- Auth routes under `/auth`.
- User dashboard under `/dashboard`.
- Admin console under `/admin`.
- Calls the API through `apps/web/src/lib/api.ts`, attaching a Neon Auth bearer token.
- Does not access the database directly.

### API (`apps/api`)

- Global prefix `api/v1`.
- JWT authentication with `AuthGuard`; role checks with `RolesGuard`.
- Auto-provisions a `Profile` on the first authenticated request.
- Template and template-version CRUD.
- Pricing resolution and generation creation with credit reservation.
- Credit ledger, subscriptions, credit packs, and Stripe webhooks.
- Admin reporting and audit logs.
- R2 presigned uploads.

The API also contains a legacy in-process generation path in
`apps/api/src/generations/generations.service.ts`. The worker is the durable background
execution path. Do not run both for the same generation.

### Worker (`apps/worker`)

- Outbox dispatcher publishes pending events to QStash.
- QStash webhook receiver verifies signatures and runs submit/poll/finalize handlers.
- fal.ai webhook receiver verifies signatures and advances generations.
- Downloads provider output and uploads it to R2.
- Refunds reserved credits on failure.

### Shared (`packages/shared`)

- Zod schemas used by both API and web.
- Placeholder parsing and validation for prompt templates.
- Pricing resolution: provider cost, markup, customer price, credits.
- Slug generation and reserved-slug rules.

## Request lifecycle

### Authenticated API request

```mermaid
sequenceDiagram
    participant B as Browser
    participant W as Web
    participant A as API
    participant N as Neon Auth
    participant D as Database

    B->>W: Open page
    W->>N: authClient.token()
    N-->>W: JWT
    W->>A: GET /api/v1/... + Bearer JWT
    A->>N: Fetch JWKS / verify JWT
    A->>D: Upsert Profile by authUserId
    A->>A: RolesGuard checks role
    A->>D: Query / mutate
    D-->>A: Result
    A-->>W: JSON
    W-->>B: Render
```

### Generation creation

```mermaid
sequenceDiagram
    participant U as User
    participant A as API
    participant D as Database
    participant OB as Outbox
    participant WK as Worker
    participant Q as QStash
    participant F as fal.ai

    U->>A: POST /api/v1/generations
    A->>D: Load template + published version + model prices
    A->>A: Validate bindings + resolve pricing snapshot
    A->>D: Reserve credits (CreditBucket + CreditTransaction)
    A->>D: Create Generation (QUEUED)
    A->>OB: Create generation.submit event
    OB-->>WK: Dispatcher claims event
    WK->>Q: Publish signed job
    Q->>WK: POST /api/v1/webhooks/qstash
    WK->>F: Submit generation
    F-->>WK: request_id
    WK->>OB: Create generation.poll event
    Q->>WK: Poll job
    WK->>F: Poll status
    F-->>WK: completed + output URL
    WK->>D: Status FINALIZING
    WK->>F: Download output
    WK->>R2: Upload asset
    WK->>D: COMPLETED + CAPTURE transaction
```

## Data boundaries

| Data | Owner | Storage |
| --- | --- | --- |
| User identity | Neon Auth | Neon Auth managed tables |
| Application profile and role | API | `Profile` |
| Templates and versions | API | `Template`, `TemplateVersion`, `TemplateInput` |
| Provider costs, markup, plans | API | `ModelPrice`, `PlatformPricingSettings`, `ModelMarkupOverride`, `SubscriptionPlan` |
| Credits | API | `CreditBucket`, `CreditGrant`, `CreditTransaction` |
| Generation state | API creates, worker advances | `Generation` |
| Job queue | Worker | `OutboxEvent` plus QStash |
| Media | API presigns, worker writes outputs | Cloudflare R2 plus `Asset` metadata |
| Billing events | API | `BillingWebhookEvent` |

## Security boundaries

- Public internet to API: bearer JWT required except health, Stripe webhook, and auth.
- Public internet to worker: only signed QStash and fal.ai webhooks; do not expose admin data.
- API to database: Prisma with pooled connection; migrations use direct connection.
- API/worker to R2: server-side credentials; browsers receive short-lived presigned URLs.
- Stripe: webhook signature verification and event idempotency.
- QStash/fal.ai: signature verification on every webhook.

## Known architectural gaps

1. **Dual generation execution paths.** The API has an in-process submit/poll loop and the
   worker has the durable path. The API path should be removed or gated.
2. **Subscription/credit-pack request context.** `UserSubscriptionController` and
   `UserCreditPacksController` read `req.user.id`, but `AuthGuard` sets `req.profile`.
   Those endpoints will fail until they use the profile ID.
3. **Credits controller identity mismatch.** `CreditsController` passes
   `profile.authUserId` to services that expect the internal `Profile.id`.
4. **Stripe side effects.** Webhook handlers verify and log but do not activate, cancel, or
   grant entitlements.
5. **Infrastructure is a baseline, not production-complete.** Dockerfiles exist for web, API,
   and worker, and AWS Terraform lives under `infrastructure/aws`. Open items include worker
   target-group attachment, immutable image tags, the missing `KIE_KEY` secret, remote Terraform
   state, and CI. See [INFRASTRUCTURE.md](./INFRASTRUCTURE.md).

## Related documents

- [DATABASE.md](./DATABASE.md)
- [API_REFERENCE.md](./API_REFERENCE.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [INFRASTRUCTURE.md](./INFRASTRUCTURE.md)
- [DEPLOYMENT.md](./DEPLOYMENT.md)
