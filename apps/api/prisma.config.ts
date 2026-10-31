// prisma.config.ts
// Neon + Prisma ORM + ESM setup.
//
// Runtime: Prisma Client uses the pooled DATABASE_URL via @prisma/adapter-neon.
// CLI (migrations): reads the direct DIRECT_URL from this config.
//
// Docs: https://www.prisma.io/docs/orm/v6/overview/databases/neon
//   - Pooled connection string (DATABASE_URL) for Prisma Client at runtime.
//   - Direct connection string (DIRECT_URL) for Prisma CLI (migrate, db pull, etc.).
//   - `@prisma/adapter-neon` adapter bridges Prisma Client to Neon's pooled connection.

import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: {
    url: env("DIRECT_URL"),
  },
});
