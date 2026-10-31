// src/config/config.module.ts
import { Module } from "@nestjs/common";
import { ConfigModule as NestConfigModule, ConfigService } from "@nestjs/config";
import { envSchema } from "./env.schema.js";

@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env"],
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
