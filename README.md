# Recreate

Template-first AI video generation SaaS platform.

<details name="recreate-screenshots" open>
<summary><strong>Home</strong></summary>

![Recreate home page](assets/home.png)

Marketing home page with product positioning and primary calls to action.

</details>


## Screenshots

Click a preview to open the full-size image, or expand a panel below to view it inline.

| Home | User dashboard |
| --- | --- |
| <a href="assets/home.png"><img src="assets/home.png" alt="Recreate home page" width="420"></a> | <a href="assets/user-dashboard.png"><img src="assets/user-dashboard.png" alt="Recreate user dashboard" width="420"></a> |

| Video generation | Templates |
| --- | --- |
| <a href="assets/video-generation.png"><img src="assets/video-generation.png" alt="Recreate video generation form" width="420"></a> | <a href="assets/templates.png"><img src="assets/templates.png" alt="Recreate template gallery" width="420"></a> |

| Models | Admin dashboard |
| --- | --- |
| <a href="assets/models.png"><img src="assets/models.png" alt="Recreate model picker" width="420"></a> | <a href="assets/admin-dashboard.png"><img src="assets/admin-dashboard.png" alt="Recreate admin dashboard" width="420"></a> |




## What is in this repository

Recreate is a pnpm/Turborepo monorepo with a Next.js web app, a NestJS API, a NestJS
background worker, Neon PostgreSQL via Prisma, Cloudflare R2 uploads, Upstash QStash, Neon
Auth, Stripe test-mode billing primitives, and two AI video providers: **fal.ai** and
**KIE AI**.

## Architecture

- **Monorepo**: pnpm workspaces + Turborepo
- **Web**: Next.js 16 App Router + TypeScript
- **API**: NestJS + TypeScript
- **Worker**: NestJS background worker for provider jobs
- **Database**: Neon PostgreSQL + Prisma
- **Storage**: Cloudflare R2 (presigned uploads)
- **Queue**: Upstash QStash + transactional outbox
- **AI providers**: fal.ai (`FAL`) and KIE AI (`KIE`) through a shared provider registry
- **Auth**: Neon Auth with RBAC
- **Payments**: Stripe (partially implemented)
- **Deployment**: Docker images on AWS ECS Fargate with Terraform under `infrastructure/aws`
  (baseline; see [docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md))

## Features

- Template-first video generation with dynamic inputs
- Immutable template versions and publishing workflow
- Provider-aware model picker and generation history
- Generalized billing: `OUTPUT`, `INPUT`, and `INPUT_AND_OUTPUT` seconds
- Verified per-model pricing rules and platform markup controls
- Reference-video duration and limits with model-first upload validation
- Credit ledger with reservations, captures, and refunds
- Async generation pipeline with provider polling/webhooks
- Admin pricing, model, provider, plan, and credit-pack management
- Secure uploads to R2
- Role-based access control
- Health checks and audit logs

## Prerequisites

- Node.js 20 or newer (Node 22 recommended)
- pnpm 9.15.x (`corepack enable`, then `corepack prepare pnpm@9.15.0 --activate`)
- Neon PostgreSQL with Neon Auth enabled
- Cloudflare R2 bucket and API token
- Upstash QStash instance and signing keys
- fal.ai API key for `FAL` models
- KIE AI API key for `KIE` models
- Stripe test keys if exercising checkout/webhooks
- `ffmpeg` / `ffprobe` available for watermarking

You only need the provider key for providers you intend to use. Secrets belong in local
`.env` files only; never commit them.

## Local setup

```bash
# 1. Install dependencies
pnpm install

# 2. Create per-app environment files
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
# apps/worker/.env has no committed template; build it from docs/ENVIRONMENT.md.
# Fill every value with a local placeholder or real test credential. Never commit it.

# 3. Generate the Prisma client and apply migrations
pnpm --filter @repo/api prisma:generate
pnpm --filter @repo/api prisma:migrate

# 4. Seed the base model registry
pnpm --filter @repo/api prisma:seed

# Optional: seed KIE video-to-video models and prices
pnpm --filter @repo/api prisma:seed:kie-v2v

# 5. Seed plans and Stripe billing-price mappings explicitly
cd apps/api
node prisma/seed-subscriptions.mjs
node prisma/seed-billing-prices.mjs
cd ../..

# 6. Build shared packages after changing shared code
pnpm --filter @repo/shared build

# 7. Start all services
pnpm dev
```

The root `.env.example` documents shared values; it is not automatically loaded by every
service. Each app reads its own `.env` from its working directory.

## Services

| Service | Default URL |
| --- | --- |
| Web | http://localhost:3000 |
| API | http://localhost:4000 |
| Worker | http://localhost:4001 |

Run one service at a time if needed:

```bash
pnpm --filter @repo/api dev
pnpm --filter @repo/worker dev
pnpm --filter @repo/web dev
```

## First-use checks

1. `GET http://localhost:4000/api/v1/health` returns `{ "status": "ok" }`.
2. Sign up at http://localhost:3000/auth/signup.
3. Promote your account to admin in the database:
   ```sql
   UPDATE "Profile" SET role = 'ADMIN' WHERE email = 'you@example.com';
   ```
4. Sign out and back in.
5. Open http://localhost:3000/admin.
6. Confirm the model has an active `ModelPrice`, matching capabilities, and the selected
   provider key is configured before generating.

## Useful commands

```bash
pnpm build
pnpm lint
pnpm --filter @repo/shared test
pnpm --filter @repo/api test
pnpm --filter @repo/worker test
pnpm --filter @repo/web test
pnpm --filter @repo/api prisma:studio
```

## Documentation

Start with [docs/README.md](docs/README.md).

| Topic | Document |
| --- | --- |
| Product overview | [docs/PRODUCT_OVERVIEW.md](docs/PRODUCT_OVERVIEW.md) |
| Plans and pricing | [docs/PLANS_AND_PRICING.md](docs/PLANS_AND_PRICING.md) |
| Local setup | [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md) |
| Environment variables | [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) |
| AI providers and KIE setup | [docs/PROVIDERS.md](docs/PROVIDERS.md) |
| Reference videos and duration rules | [docs/REFERENCE_VIDEOS.md](docs/REFERENCE_VIDEOS.md) |
| Architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| AWS infrastructure and request lifecycle | [docs/INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md) |
| Database | [docs/DATABASE.md](docs/DATABASE.md) |
| API reference | [docs/API_REFERENCE.md](docs/API_REFERENCE.md) |
| Generation pipeline | [docs/GENERATION_PIPELINE.md](docs/GENERATION_PIPELINE.md) |
| Billing and credits | [docs/BILLING_AND_CREDITS.md](docs/BILLING_AND_CREDITS.md) |
| Templates | [docs/TEMPLATES.md](docs/TEMPLATES.md) |
| Deployment | [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Security | [docs/SECURITY.md](docs/SECURITY.md) |
| Operations runbook | [docs/OPERATIONS_RUNBOOK.md](docs/OPERATIONS_RUNBOOK.md) |
| Testing | [docs/TESTING.md](docs/TESTING.md) |
| Production checklist | [docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md) |
| AI cost and monetization | [docs/AI-MONETZATION.md](docs/AI-MONETZATION.md) |

## Production readiness

The platform is not launch-ready. Review
[docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md) for blocking items, including
credential rotation, Stripe lifecycle implementation, generation pipeline ownership, and
credit reconciliation.


## Screenshots


<details name="recreate-screenshots">
<summary><strong>User dashboard</strong></summary>

![Recreate user dashboard](assets/user-dashboard.png)

Signed-in dashboard with credits, generations, and template entry points.

</details>

<details name="recreate-screenshots">
<summary><strong>Video generation</strong></summary>

![Recreate video generation form](assets/video-generation.png)

Template-driven generation form with inputs, pricing, and generation status.

</details>

<details name="recreate-screenshots">
<summary><strong>Templates</strong></summary>

![Recreate template gallery](assets/templates.png)

Browse published templates and open the generate flow.

</details>

<details name="recreate-screenshots">
<summary><strong>Models</strong></summary>

![Recreate model picker](assets/models.png)

Admin model management and provider capabilities.

</details>

<details name="recreate-screenshots">
<summary><strong>Admin dashboard</strong></summary>

![Recreate admin dashboard](assets/admin-dashboard.png)

Admin overview for platform operations and moderation.

</details>

## License

This project is licensed under the [MIT License](LICENSE).
