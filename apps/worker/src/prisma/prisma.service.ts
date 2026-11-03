// src/prisma/prisma.service.ts
import { INestApplication, Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("[Worker] DATABASE_URL is missing");
  }

  const parsed = new URL(databaseUrl);

  console.log("[Worker DB]", {
    host: parsed.hostname,
    port: parsed.port || "5432",
    database: parsed.pathname,
    sslmode: parsed.searchParams.get("sslmode"),
  });

  const adapter = new PrismaPg({
    connectionString: databaseUrl,
  });

  super({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
}

  async onModuleInit() {
    await this.$connect();
    const result = await this.$queryRaw`SELECT 1 AS ok`;
  console.log('Database connected successfully!', result);
  }

  async onModuleDestroy() {
    await this.$disconnect();
    console.log('Database disconnected successfully!');
  }

  enableShutdownHooks(app: INestApplication) {
    process.on("beforeExit", async () => {
      await app.close();
    });
  }
}
