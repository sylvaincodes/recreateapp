# Recreate

Template-first AI video generation SaaS platform.

## Architecture

- **Monorepo**: pnpm workspaces + Turborepo
- **Web**: Next.js 16 App Router + TypeScript
- **API**: NestJS + TypeScript
- **Worker**: NestJS background worker for provider jobs
- **Database**: Neon PostgreSQL + Prisma
- **Storage**: Cloudflare R2 (presigned uploads)
- **Queue**: Upstash QStash + transactional outbox
- **AI Provider**: fal.ai
- **Auth**: Neon Auth with RBAC
- **Payments**: Stripe (partially implemented)
- **Deployment**: Docker to AWS (planned; not yet in the repository)

## Features

- Template-first video generation with dynamic inputs
- Immutable template versions and publishing workflow
- Credit ledger with reservations, captures, and refunds
- Async generation pipeline with provider webhooks
- Admin pricing, model, plan, and credit-pack management
- Secure uploads to R2
- Role-based access control
- Health checks and audit logs

## Getting Started

```bash
# Install dependencies
pnpm install

# Configure per-app environment files
#   apps/api/.env
#   apps/worker/.env
#   apps/web/.env.local
# See docs/ENVIRONMENT.md for required variables.

# Generate Prisma client and apply migrations
pnpm --filter @repo/api prisma:generate
pnpm --filter @repo/api prisma:migrate

# Seed models, then plans/packs/prices explicitly
pnpm --filter @repo/api prisma:seed
cd apps/api
node prisma/seed-subscriptions.mjs
node prisma/seed-billing-prices.mjs
cd ../..

# Start all services
pnpm dev
```

## Services

- Web: http://localhost:3000
- API: http://localhost:4000
- Worker: http://localhost:4001

## Documentation

Start with [docs/README.md](docs/README.md).

| Topic | Document |
| --- | --- |
| Product overview | [docs/PRODUCT_OVERVIEW.md](docs/PRODUCT_OVERVIEW.md) |
| Plans and pricing | [docs/PLANS_AND_PRICING.md](docs/PLANS_AND_PRICING.md) |
| Local setup | [docs/GETTING_STARTED.md](docs/GETTING_STARTED.md) |
| Environment variables | [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) |
| Architecture | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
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
| AI cost and monetization | [docs/AI-Generation-Cost-Monetization.md](docs/AI-Generation-Cost-Monetization.md) |

## Production readiness

The platform is not launch-ready. Review
[docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md) for blocking items, including
credential rotation, Stripe lifecycle implementation, generation pipeline ownership, and
credit reconciliation.
