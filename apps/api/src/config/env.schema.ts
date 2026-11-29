// src/config/env.schema.ts
import { z } from "zod";

const optionalEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().optional(),
);

const optionalUrlEnv = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().url().optional(),
);

export const envSchema = z.object({
  DATABASE_URL: z.string().url("DATABASE_URL must be a valid PostgreSQL connection string"),
  API_PORT: z.string().default("4000"),
  NEON_AUTH_BASE_URL: z.string().url("NEON_AUTH_BASE_URL must be a valid URL (Managed Better Auth URL from Neon console)"),
  WEB_ORIGIN: z.string().url("WEB_ORIGIN must be a valid origin (e.g. http://localhost:3000)"),
  NODE_ENV: z.string().default("development"),
  FAL_KEY: optionalEnv,
  KIE_KEY: optionalEnv,
  UPSTASH_EMAIL: optionalEnv,
  UPSTASH_API_KEY: optionalEnv,
  UPSTASH_REDIS_REST_URL: optionalEnv,
  UPSTASH_REDIS_REST_TOKEN: optionalEnv,
  QSTASH_URL: optionalEnv,
  QSTASH_TOKEN: optionalEnv,
  QSTASH_CURRENT_SIGNING_KEY: optionalEnv,
  QSTASH_NEXT_SIGNING_KEY: optionalEnv,
  R2_ACCOUNT_ID: optionalEnv,
  R2_ACCESS_KEY_ID: optionalEnv,
  R2_SECRET_ACCESS_KEY: optionalEnv,
  R2_ENDPOINT: optionalEnv,
  R2_BUCKET: optionalEnv,
  R2_PUBLIC_BUCKET: optionalEnv,
  R2_PUBLIC_BASE_URL: optionalUrlEnv,
  R2_PUBLIC_URL: optionalUrlEnv,
  STORAGE_PROVIDER: optionalEnv,
  LOCAL_STORAGE_DIR: optionalEnv,
  STRIPE_SECRET_KEY: optionalEnv,
  STRIPE_WEBHOOK_SECRET: optionalEnv,
  FFMPEG_PATH: optionalEnv,
  FFPROBE_PATH: optionalEnv,
  WATERMARK_PATH: optionalEnv,
});

export type Env = z.infer<typeof envSchema>;
