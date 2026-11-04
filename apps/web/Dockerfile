# Stage 1: Prune the monorepo to only what @repo/web needs
FROM node:22-slim AS prune
WORKDIR /app
RUN corepack enable
COPY . .
RUN npx turbo prune --scope=@repo/web --docker

# Stage 2: Install full dependencies and build
FROM node:22-slim AS deps
WORKDIR /app
COPY --from=prune /app/out/json/ .
COPY --from=prune /app/out/pnpm-lock.yaml .
RUN pnpm install --frozen-lockfile
COPY --from=prune /app/out/full/ .
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_NEON_AUTH_BASE_URL
ARG NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_NEON_AUTH_BASE_URL=$NEXT_PUBLIC_NEON_AUTH_BASE_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
RUN pnpm --filter @repo/web build

# Stage 3: Production-only runtime image (Next.js standalone)
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV NEXT_TELEMETRY_DISABLED=1
# Next.js standalone output is nested under apps/web/.next/standalone/apps/web/
COPY --from=deps /app/apps/web/.next/standalone/node_modules ./node_modules
COPY --from=deps /app/apps/web/.next/standalone/apps/web ./apps/web
COPY --from=deps /app/apps/web/.next/standalone/apps/web/.next/static ./apps/web/.next/static
COPY --from=deps /app/apps/web/.next/standalone/apps/web/public ./apps/web/public
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
