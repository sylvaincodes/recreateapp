// prisma.config.ts
// Neon + Prisma ORM + ESM setup.
//
// Runtime: Prisma Client uses the pooled DATABASE_URL via @prisma/adapter-neon.
// CLI (migrations): reads the direct DIRECT_URL from this config.
//
// Docs: https://www.prisma.io/docs/orm/v6/overview/databases/neon

import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: {
    url: env("DIRECT_URL"),
  },
});
