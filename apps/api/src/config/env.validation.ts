// src/config/env.validation.ts
import { envSchema } from "./env.schema.js";

export function validateEnv(): Record<string, string | undefined> {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error("❌ Invalid environment variables:");
    for (const [path, errors] of Object.entries(parsed.error.flatten().fieldErrors)) {
      console.error(`  ${path}: ${errors.join(", ")}`);
    }
    process.exit(1);
  }

  return parsed.data as Record<string, string | undefined>;
}
