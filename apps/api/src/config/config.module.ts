// src/config/config.module.ts
import { Logger, Module } from "@nestjs/common";
import { ConfigService, ConfigModule as NestConfigModule } from "@nestjs/config";
import { resolve } from "path";
import { envSchema } from "./env.schema.js";
Logger.error(
  "[Stripe] Secret key loaded:",
  Boolean(process.env.STRIPE_SECRET_KEY),
);
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(process.cwd(), ".env"),
      validate: (env: Record<string, unknown>) => {
        const parsed = envSchema.safeParse(env);
        if (!parsed.success) {
          console.error("❌ Invalid environment variables:");
          for (const [path, errors] of Object.entries(
            parsed.error.flatten().fieldErrors,
          )) {
            console.error(`  ${path}: ${errors.join(", ")}`);
          }
          process.exit(1);
        }
        return parsed.data as Record<string, string | unknown>;
      },
    }),
  ],
  providers: [ConfigService],
  exports: [ConfigService],
})
export class ConfigModule {}
