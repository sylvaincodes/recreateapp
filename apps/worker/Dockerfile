# Stage 1: Prune the monorepo to only what @repo/worker needs
FROM node:22-slim AS prune
WORKDIR /app
RUN corepack enable
COPY . .
RUN npx turbo prune --scope=@repo/worker --docker

# Stage 2: Install full dependencies and build
FROM node:22-slim AS deps
WORKDIR /app
COPY --from=prune /app/out/json/ .
COPY --from=prune /app/out/pnpm-lock.yaml .
RUN pnpm install --frozen-lockfile
COPY --from=prune /app/out/full/ .
RUN pnpm --filter @repo/worker build

# Stage 3: Production-only runtime image
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV WORKER_PORT=4001
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/worker/dist ./apps/worker/dist
COPY --from=deps /app/apps/worker/prisma ./apps/worker/prisma
COPY --from=deps /app/apps/worker/package.json ./apps/worker/package.json
EXPOSE 4001
CMD ["node", "apps/worker/dist/main.js"]
