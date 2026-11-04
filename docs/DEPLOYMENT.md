# Deployment

> Current state: the repository has no Dockerfiles, Compose file, or infrastructure-as-code.
> The direction is to package the web, API, and worker as Docker images and deploy them to
> AWS. This document describes the intended deployment and the changes required first.
> Nothing here is implemented yet.

## Target AWS topology

```mermaid
flowchart TB
    users[Users] --> CF[CloudFront]
    CF --> Web[ECS web service / Next.js]
    Web --> ALB[Application Load Balancer]
    ALB --> API[ECS API service / NestJS]
    API --> Neon[(Neon PostgreSQL)]
    API --> R2[(Cloudflare R2)]
    API --> Stripe[Stripe]
    Worker[ECS worker service / NestJS] --> Neon
    Worker --> R2
    Worker --> QStash[Upstash QStash]
    QStash --> WLB[Worker public endpoint]
    FAL[fal.ai] --> WLB
    WLB --> Worker
    Stripe --> API
    SM[AWS Secrets Manager] -.-> API
    SM -.-> Worker
    SM -.-> Web
```

Recommended baseline:

- **Web**: ECS Fargate service behind CloudFront, or AWS Amplify if you prefer managed Next.js.
- **API**: ECS Fargate service behind an ALB, at least two tasks across availability zones.
- **Worker**: ECS Fargate service with a stable public HTTPS endpoint for QStash and fal.ai
  webhooks. Do not expose it to users.
- **Database**: keep Neon. If you move to RDS, replace the Prisma Neon adapter and verify
  connection pooling.
- **Storage**: keep Cloudflare R2.
- **Queue**: keep Upstash QStash.
- **Secrets**: AWS Secrets Manager or SSM Parameter Store, injected at task runtime.
- **Logs**: CloudWatch Logs.
- **Images**: ECR.

## Required code changes before containerizing

1. **Make QStash callback URLs configurable.** `QStashClientService` hardcodes
   `http://localhost:4001/api/v1/webhooks/qstash`.
2. **Choose one generation execution path.** The API currently runs an in-process poll loop;
   the worker path is not triggered by generation creation.
3. **Fix the worker finalize output URL.** Webhook-triggered finalize can read an empty
   `_outputUrl`.
4. **Add `output: "standalone"` to `apps/web/next.config.ts`** if you want small web images,
   or include full `node_modules` and run `next start`.
5. **Fix user subscription/credit-pack controllers** to use `req.profile.id`.
6. **Fix credits controllers** to pass the profile ID, not the auth subject.
7. **Add a production migration command** and run it as a one-off ECS task, not from every
   API task.
8. **Add health/readiness endpoints** that verify database connectivity. The current
   `/api/v1/health` always returns `ok` without checking dependencies.
9. **Verify QStash and fal.ai signature implementations** against provider documentation.

## Docker image plan

Use one multi-stage Dockerfile per app or a single Dockerfile with build targets.

### API image

Build stage:

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @repo/api prisma:generate
RUN pnpm --filter @repo/api build
```

Runtime stage:

- Copy `apps/api/dist`, `apps/api/prisma`, `apps/api/package.json`, the pnpm store or
  production `node_modules`, and `packages/shared`.
- Run `node dist/main.js`.
- Do not copy `.env`.
- Expose `API_PORT` (default `4000`).

### Worker image

Same shape as the API, but run `node dist/main.js` from `apps/worker` and expose
`WORKER_PORT` (default `4001`). The worker needs the same database and R2 access as the API.
It does not need Stripe keys unless shared env is injected wholesale.

### Web image

Next.js needs build-time access to `NEXT_PUBLIC_*` variables because they are embedded in the
bundle. Build the image per environment, or adopt runtime configuration.

If using `output: "standalone"`:

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_NEON_AUTH_BASE_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_NEON_AUTH_BASE_URL=$NEXT_PUBLIC_NEON_AUTH_BASE_URL
RUN pnpm --filter @repo/web build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
```

Verify paths after the first build; the standalone layout depends on the workspace root.

## Build and push

```bash
docker build -f apps/api/Dockerfile -t recreate-api .
docker build -f apps/worker/Dockerfile -t recreate-worker .
docker build -f apps/web/Dockerfile --build-arg NEXT_PUBLIC_API_URL=... -t recreate-web .

aws ecr get-login-password --region <region> | docker login --username AWS --password-stdin <account>.dkr.ecr.<region>.amazonaws.com
docker tag recreate-api:latest <account>.dkr.ecr.<region>.amazonaws.com/recreate-api:latest
docker push <account>.dkr.ecr.<region>.amazonaws.com/recreate-api:latest
```

Use immutable tags (git SHA) in production, not `latest`.

## Configuration and secrets

- Store `DATABASE_URL`, `DIRECT_URL`, `NEON_AUTH_*`, `R2_*`, `QSTASH_*`, `FAL_KEY`,
  `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` in Secrets Manager.
- Inject non-secret configuration (`WEB_ORIGIN`, ports, `NODE_ENV`) as task environment
  variables.
- Keep `NEXT_PUBLIC_*` values in the web build pipeline; they are public.
- Grant the ECS task execution role permission to read only the required secret ARNs.

## Database migrations

Run migrations as a dedicated deployment step:

```bash
pnpm --filter @repo/api exec prisma migrate deploy
```

Use `DIRECT_URL` for the migration connection. Do not run `migrate dev` in production.
Seed scripts are not migrations; run them only when intentionally updating catalog data.

## Service configuration

### API

- ALB health check: `GET /api/v1/health`.
- Set `WEB_ORIGIN` to the exact CloudFront/web origin.
- Stripe webhook URL: `https://api.example.com/api/v1/webhooks/stripe`.
- R2 bucket CORS must allow `PUT` and `GET` from `WEB_ORIGIN`.

### Worker

- Give the worker a stable HTTPS hostname, for example `worker.example.com`.
- Update `QStashClientService` to publish to
  `https://worker.example.com/api/v1/webhooks/qstash`.
- Configure fal.ai webhook delivery to `https://worker.example.com/api/v1/webhooks/fal`.
- Health check: add a real readiness endpoint before relying on ECS health checks.
- Do not place the worker behind authentication; rely on provider signatures.

### Web

- Set `NEXT_PUBLIC_API_URL` to the public API origin.
- Configure Neon Auth trusted origins and redirect URLs for the production domain.
- Serve over HTTPS only.

## Deployment order

1. Provision ECR repositories, secrets, and CloudWatch log groups.
2. Build and push images.
3. Run database migrations.
4. Deploy the API and verify health, auth, and a read-only endpoint.
5. Deploy the worker and verify outbox dispatch and webhook verification.
6. Deploy the web app and verify sign-in, templates, and admin access.
7. Register Stripe, QStash, and fal.ai webhook URLs.
8. Run the smoke tests in [PRODUCTION_CHECKLIST.md](./PRODUCTION_CHECKLIST.md).

## Rollback

- Keep the previous image tag and ECS task definition revision.
- Roll back web, API, and worker together when a schema or job contract changes.
- Do not roll back across a destructive migration without a data restore plan.
- Pause outbox dispatch if a bad worker build could corrupt generation state.

## Backups and retention

- Enable Neon point-in-time recovery and take a pre-migration snapshot.
- R2 outputs are user-facing assets; define retention and deletion policy.
- Keep audit logs and billing webhook events for the compliance period you choose.
- Export CloudWatch logs to S3 if you need long retention.

## Cost controls

- Set ECS autoscaling on CPU and request count for API and web.
- Run at least one worker task; scale workers on outbox backlog, not CPU alone.
- Set CloudWatch alarms for outbox failures, generation failures, and 5xx rates.
- Neon and R2 costs scale with usage; monitor storage and compute.

## Related documents

- [ENVIRONMENT.md](./ENVIRONMENT.md)
- [SECURITY.md](./SECURITY.md)
- [OPERATIONS_RUNBOOK.md](./OPERATIONS_RUNBOOK.md)
- [PRODUCTION_CHECKLIST.md](./PRODUCTION_CHECKLIST.md)
