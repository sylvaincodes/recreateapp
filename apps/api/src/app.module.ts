// src/app.module.ts
import { Module } from "@nestjs/common";
import { ConfigModule } from "./config/config.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { UsersModule } from "./users/users.module.js";
import { HealthController } from "./health/health.controller.js";
import { ProviderModelsModule } from "./provider-models/provider-models.module.js";
import { StorageModule } from "./storage/storage.module.js";
import { TemplatesModule } from "./templates/templates.module.js";

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    AuthModule,
    UsersModule,
    ProviderModelsModule,
    StorageModule,
    TemplatesModule,
  ],
  controllers: [HealthController],
  providers: [],
})
export class AppModule {}
