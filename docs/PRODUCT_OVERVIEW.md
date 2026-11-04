# Product Overview

## What Recreate is

Recreate is a template-first AI video generation platform. Users choose a curated
template, provide text and media inputs, spend credits, and receive a generated video.
Administrators author templates, versions, model pricing, and subscription plans.

The product is built as a pnpm/Turborepo monorepo:

- `apps/web` - Next.js App Router frontend (marketing, auth, dashboard, admin).
- `apps/api` - NestJS HTTP API (auth, templates, generations, billing, admin).
- `apps/worker` - NestJS background worker (provider submission, polling, finalizing).
- `packages/shared` - shared Zod schemas, types, and pricing helpers.

## Target users

| Persona | Needs |
| --- | --- |
| Creator / marketer | Fast, repeatable short-form video from a proven template |
| Small business | Brand-consistent video without a production team |
| Template editor | Build and version templates without editing code |
| Platform admin | Control model costs, markup, plans, and credit packs |

## Core user journeys

### 1. Generate a video

1. User signs in through Neon Auth.
2. Dashboard lists published templates from `GET /api/v1/templates`.
3. User opens a template, fills dynamic inputs, and submits a generation.
4. API resolves a pricing snapshot, reserves credits, writes the generation, and queues work.
5. Worker submits the request to fal.ai, polls or receives a webhook, downloads the output to R2, and captures credits.
6. Dashboard shows the completed asset or the failure reason; failed generations refund reserved credits.

### 2. Buy credits or subscribe

1. User views plans and credit packs.
2. A checkout session should be created through Stripe and mapped through `BillingPrice`.
3. Stripe webhooks should activate the subscription, grant monthly credits, or add purchased credits.
4. The dashboard shows balance and ledger history.

> Current gap: the plan catalog and credit-pack APIs exist, but the user-facing purchase
> flow and most Stripe webhook side effects are not implemented. See
> [PLANS_AND_PRICING.md](./PLANS_AND_PRICING.md) and [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md).

### 3. Author a template

1. Editor creates a draft template and version in the admin UI.
2. Editor configures model, prompt template, inputs, access level, and optional credit override.
3. Editor previews pricing with `POST /api/v1/admin/templates/pricing-preview`.
4. Editor publishes the version; only published versions are available to users.
5. Editing a published template creates a new draft version instead of mutating history.

### 4. Operate and price the platform

1. Admin maintains model prices, markup overrides, and platform pricing settings.
2. Admin activates or deactivates subscription plans and credit packs.
3. Admin reviews generations, audit logs, and accounts.
4. Operators monitor outbox failures, generation failures, and credit reconciliation.

## Feature map

| Area | Status | Notes |
| --- | --- | --- |
| Template-first generation | Current | Dynamic inputs, versioning, publishing |
| Async generation pipeline | Current | Outbox plus QStash plus fal.ai |
| Credit reserve/capture/refund ledger | Current | Append-only `CreditTransaction` |
| Admin pricing and plan CRUD | Current | Settings UI now wired to API |
| R2 uploads | Current | Presigned admin upload flow |
| RBAC | Current | `USER`, `TEMPLATE_EDITOR`, `MODERATOR`, `SUPPORT`, `ADMIN` |
| Stripe checkout | Gap | Provider adapter exists; user checkout endpoint does not |
| Subscription lifecycle webhooks | Gap | Handlers log but do not persist transitions |
| Daily free generation enforcement | Gap | Schema exists; no runtime enforcement |
| Public pricing page accuracy | Gap | Marketing copy and DB seed values differ |
| Docker/AWS deployment | Planned | Current docs assume local or managed services |

## Explicit product limitations

- The product is video-to-video/reference-to-video focused; template inputs still support
  images and general model parameters.
- Templates are the only generation entry point. There is no free-form generation UI.
- Credit costs are calculated from provider cost, markup, and platform conversion; they are
  not simply the `creditTier` label.
- Subscription plans currently grant credits on an explicit admin/user endpoint rather than
  automatically from a completed Stripe invoice.

## Related documents

- [PLANS_AND_PRICING.md](./PLANS_AND_PRICING.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [BILLING_AND_CREDITS.md](./BILLING_AND_CREDITS.md)
- [TEMPLATES.md](./TEMPLATES.md)
- [AI-Generation-Cost-Monetization.md](./AI-Generation-Cost-Monetization.md)
