# Recreate Documentation

This directory is the source of truth for how Recreate is built, priced, operated, and shipped.

## Start here

| If you want to... | Read |
| --- | --- |
| Understand the product and its current state | [PRODUCT_OVERVIEW.md](./PRODUCT_OVERVIEW.md) |
| Understand plans, credits, and pricing | [PLANS_AND_PRICING.md](./PLANS_AND_PRICING.md) |
| Run the stack locally | [GETTING_STARTED.md](./GETTING_STARTED.md) |
| Configure environment variables | [ENVIRONMENT.md](./ENVIRONMENT.md) |
| Configure fal.ai or KIE AI providers | [PROVIDERS.md](./PROVIDERS.md) |
| Understand reference-video limits and duration | [REFERENCE_VIDEOS.md](./REFERENCE_VIDEOS.md) |
| Understand the system design | [ARCHITECTURE.md](./ARCHITECTURE.md) |
| Understand the AWS infrastructure and request path | [INFRASTRUCTURE.md](./INFRASTRUCTURE.md) |
| Work with the database | [DATABASE.md](./DATABASE.md) |
| Call or extend the API | [API_REFERENCE.md](./API_REFERENCE.md) |
| Work on video generation | [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md) |
| Work on billing or credits | [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md) |
| Create or edit templates | [TEMPLATES.md](./TEMPLATES.md) |
| Deploy the system | [DEPLOYMENT.md](./DEPLOYMENT.md) |
| Review security posture | [SECURITY.md](./SECURITY.md) |
| Respond to an incident | [OPERATIONS_RUNBOOK.md](./OPERATIONS_RUNBOOK.md) |
| Run tests | [TESTING.md](./TESTING.md) |
| Test locally with Stripe and ffmpeg | [TESTING_LOCALHOST.md](./TESTING_LOCALHOST.md) |
| Stripe integration and local webhooks | [STRIPE.md](./STRIPE.md) |
| Decide whether the platform is launch-ready | [PRODUCTION_CHECKLIST.md](./PRODUCTION_CHECKLIST.md) |

## Pricing and unit economics

The detailed credit-cost math and margin analysis lives in
[AI-MONETZATION.md](./AI-MONETZATION.md).
The customer-facing plan catalog and current billing implementation live in
[PLANS_AND_PRICING.md](./PLANS_AND_PRICING.md) and
[BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md).

## Documentation conventions

- **Current** means verified against the repository at the time of writing.
- **Gap** means the code does not yet implement the behavior described.
- **Planned** means an agreed direction that is not implemented.
- API paths are shown without the global `/api/v1` prefix unless stated otherwise.
- Money is stored in integer cents or micro-USD. Do not use floating point for billing.
- Secrets are shown only as variable names or placeholders. Never copy real credentials into documentation.

## Source-of-truth files

When a document and the code disagree, treat these as authoritative:

| Area | Source |
| --- | --- |
| Database schema | `apps/api/prisma/schema.prisma` |
| Shared validation/types | `packages/shared/src` |
| Provider adapters | `packages/shared/src/video/providers` and `apps/api/src/video-providers` |
| Reference-video rules | `packages/shared/src/reference-videos.ts` |
| Pricing rules | `packages/shared/src/pricing-rules.ts` and `packages/shared/src/pricing.ts` |
| API routes | `apps/api/src/**/*.controller.ts` |
| Generation workflow | `apps/api/src/generations` (active path) and `apps/worker/src/generations` / `apps/worker/src/outbox` (durable path) |
| Plan and credit-pack seed values | `apps/api/prisma/seed-subscriptions.mjs` |
| Provider price mapping | `apps/api/prisma/seed-billing-prices.mjs` |
| Runtime configuration | `apps/*/src` and `.env.example` files |
| AWS infrastructure | `infrastructure/aws/*.tf` |
| Container images | `apps/*/Dockerfile` |
| Root commands | `package.json` and each app's `package.json` |

## Maintenance

Update the relevant document in the same pull request as a behavior change. At minimum,
keep `PLANS_AND_PRICING.md`, `API_REFERENCE.md`, `DATABASE.md`, `ENVIRONMENT.md`,
`PROVIDERS.md`, and `REFERENCE_VIDEOS.md` in sync with code changes that affect customers
or operators.
