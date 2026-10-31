// src/app.module.ts
import { Module } from "@nestjs/common";
import { ConfigModule } from "./config/config.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { UsersModule } from "./users/users.module.js";
import { HealthController } from "./health/health.controller.js";

@Module({
  imports: [ConfigModule, PrismaModule, AuthModule, UsersModule],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
