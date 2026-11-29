# Getting Started

This guide runs the Recreate monorepo locally against Neon, Cloudflare R2, QStash, fal.ai,
and Stripe test mode.

## Prerequisites

- Node.js 20 or newer (Node 22 recommended)
- pnpm 9.15.x (`corepack enable` then `corepack prepare pnpm@9.15.0 --activate`)
- A Neon PostgreSQL database with Neon Auth enabled
- A Cloudflare R2 bucket and API token
- An Upstash QStash instance and signing keys
- A fal.ai API key
- Stripe test keys (optional until billing is exercised)

## Install

```bash
pnpm install
```

## Environment files

Each app reads its own `.env` from its working directory. Do not assume the root
`.env.example` is loaded by all services.

| App | File | Template |
| --- | --- | --- |
| API | `apps/api/.env` | `apps/api/.env.example` |
| Worker | `apps/worker/.env` | see [ENVIRONMENT.md](./ENVIRONMENT.md) |
| Web | `apps/web/.env.local` | root `.env.example` documents shared values |

At minimum, all services need the same `DATABASE_URL`, `FAL_KEY`, and `KIE_KEY` (the KIE key
is required only when the KIE provider is enabled). The API and web need matching Neon Auth
configuration. See [ENVIRONMENT.md](./ENVIRONMENT.md) for the full list.

> Security: the repository's existing `.env.example` and `apps/worker/.env` have contained
> live-looking credentials. Rotate those credentials and replace them with placeholders.

## Database setup

Run Prisma commands from the API workspace so the correct `.env` is loaded:

```bash
pnpm --filter @repo/api prisma:generate
pnpm --filter @repo/api prisma:migrate
pnpm --filter @repo/api prisma:seed
```

`prisma:seed` currently seeds the model registry only. Seed plans, credit packs, and
billing price mappings explicitly:

```bash
cd apps/api
node prisma/seed-subscriptions.mjs
node prisma/seed-billing-prices.mjs
```

The billing-price seed creates placeholder Stripe IDs. Replace them with real Stripe Price
IDs before enabling checkout.

## Run the stack

From the repository root:

```bash
pnpm dev
```

This runs Turborepo `dev` for all apps:

| Service | Default URL |
| --- | --- |
| Web | http://localhost:3000 |
| API | http://localhost:4000 |
| Worker | http://localhost:4001 |

Or run services individually:

```bash
pnpm --filter @repo/api dev
pnpm --filter @repo/worker dev
pnpm --filter @repo/web dev
```

## First-use checks

1. `GET http://localhost:4000/api/v1/health` returns `{ "status": "ok" }`.
2. Sign up at http://localhost:3000/auth/signup and verify the email if required.
3. The first authenticated API call creates a `Profile` row with role `USER`.
4. Promote your account to admin directly in the database:

```sql
UPDATE "Profile" SET role = 'ADMIN' WHERE email = 'you@example.com';
```

5. Sign out and back in so the new role is picked up.
6. Open http://localhost:3000/admin and confirm admin pages load.
7. Seed a model price and platform pricing settings before attempting a generation.

## Common setup failures

| Symptom | Likely cause |
| --- | --- |
| API exits at startup with invalid environment | Missing required variable validated by `apps/api/src/config/env.schema.ts` |
| `NEXT_PUBLIC_NEON_AUTH_BASE_URL must be set` | Web env file missing or variable not prefixed with `NEXT_PUBLIC_` |
| 401 on every API call | Web and API point at different Neon Auth projects, or JWT plugin is not enabled |
| 403 with `Insufficient role` | Profile role is not `ADMIN` / `TEMPLATE_EDITOR` |
| `Insufficient credits: no credit buckets available` | User has a cached balance but no credit bucket; grant credits through a pack or subscription |
| Prisma cannot connect | Using the pooled URL for migrations; set `DIRECT_URL` to the direct Neon URL |
| Uploads fail CORS | R2 bucket CORS does not allow `PUT`/`GET` from `WEB_ORIGIN` |

## Useful commands

```bash
pnpm build
pnpm lint
pnpm --filter @repo/api test
pnpm --filter @repo/worker test
pnpm --filter @repo/web test
pnpm --filter @repo/api prisma:studio
```

## Next steps

- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [DATABASE.md](./DATABASE.md)
- [GENERATION_PIPELINE.md](./GENERATION_PIPELINE.md)
- [TESTING.md](./TESTING.md)
