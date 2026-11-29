# Stage 1: Prune the monorepo to only what @repo/api needs
FROM node:22-slim AS prune
WORKDIR /app
RUN corepack enable
COPY . .
RUN npx turbo prune --scope=@repo/api --docker

# Stage 2: Install full dependencies and build
FROM node:22-slim AS deps
WORKDIR /app
COPY --from=prune /app/out/json/ .
COPY --from=prune /app/out/pnpm-lock.yaml .
RUN pnpm install --frozen-lockfile
COPY --from=prune /app/out/full/ .
RUN pnpm --filter @repo/api prisma:generate
RUN pnpm --filter @repo/api build

# Stage 3: Production-only runtime image
FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV API_PORT=4000
ENV FFMPEG_PATH=/usr/bin/ffmpeg
ENV FFPROBE_PATH=/usr/bin/ffprobe
ENV WATERMARK_PATH=/app/apps/api/assets/watermark.png
RUN apt-get update \
  && apt-get install -y --no-install-recommends ffmpeg \
  && rm -rf /var/lib/apt/lists/*
COPY --from=deps /app/node_modules ./node_modules
RUN node -e "require('sharp')"
COPY --from=deps /app/apps/api/dist ./apps/api/dist
COPY --from=deps /app/apps/api/prisma ./apps/api/prisma
COPY --from=deps /app/apps/api/assets ./apps/api/assets
COPY --from=deps /app/apps/api/package.json ./apps/api/package.json
EXPOSE 4000
CMD ["node", "apps/api/dist/main.js"]
