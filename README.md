# Recreate

Production-ready, modular AI video generation SaaS platform.

## Architecture
- **Monorepo**: pnpm workspaces + Turborepo for scalable builds
- **Web**: Next.js 15 (App Router) + TypeScript
- **API**: NestJS + TypeScript (modular, swappable providers)
- **Worker**: Node.js + TypeScript (queue-based job processing)
- **Database**: Neon PostgreSQL + Prisma (transactional, type-safe)
- **Storage**: Cloudflare R2 (presigned URLs, private objects)
- **Queue**: Upstash QStash
- **AI Provider**: fal.ai (adapter pattern for easy swapping)
- **Auth**: Neon Auth with RBAC
- **Payments**: Stripe (adapter pattern)

## Features
- Template-first video generation with dynamic inputs
- Credit ledger with reservations, captures, refunds (auditable)
- Admin template builder with versioning
- Async generation pipeline with webhooks
- Secure uploads to R2
- Role-based access control
- Health checks and monitoring ready

## Getting Started

```bash
# Install dependencies
pnpm install

# Setup environment
cp .env.example .env

# Generate Prisma client and push schema
pnpm db:generate
pnpm db:push
pnpm db:seed

# Start all services
pnpm dev
```

## Services
- Web: http://localhost:3000
- API: http://localhost:4000
- Worker: http://localhost:4001

## Production Ready
See [docs/PRODUCTION_CHECKLIST.md](docs/PRODUCTION_CHECKLIST.md)
