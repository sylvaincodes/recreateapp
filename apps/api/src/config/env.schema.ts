// src/config/env.schema.ts
import { z } from "zod";

export const envSchema = z.object({
  DATABASE_URL: z.string().url("DATABASE_URL must be a valid PostgreSQL connection string"),
  API_PORT: z.string().default("4000"),
  NEON_AUTH_BASE_URL: z.string().url("NEON_AUTH_BASE_URL must be a valid URL (Managed Better Auth URL from Neon console)"),
  WEB_ORIGIN: z.string().url("WEB_ORIGIN must be a valid origin (e.g. http://localhost:3000)"),
  NODE_ENV: z.string().default("development"),
});

export type Env = z.infer<typeof envSchema>;
