import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { CreditsModule } from "../credits/credits.module.js";
import { StorageModule } from "../storage/storage.module.js";
import { AuditLogsModule } from "../audit-logs/audit-logs.module.js";
import { ModelsModule } from "../models/models.module.js";
import { GenerationsController } from "./generations.controller.js";
import { AdminGenerationsController } from "./generations.controller.js";
import { GenerationsService } from "./generations.service.js";
import { PricingSettingsModule } from "../pricing-settings/pricing-settings.module.js";
import { MarkupOverridesModule } from "../markup-overrides/markup-overrides.module.js";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module.js";
import { VideoProvidersModule } from "../video-providers/video-providers.module.js";
import { ProviderSettingsModule } from "../provider-settings/provider-settings.module.js";

@Module({
  imports: [PrismaModule, AuthModule, CreditsModule, StorageModule, AuditLogsModule, ModelsModule, PricingSettingsModule, MarkupOverridesModule, SubscriptionsModule, VideoProvidersModule, ProviderSettingsModule],
  providers: [GenerationsService],
  controllers: [GenerationsController, AdminGenerationsController],
  exports: [GenerationsService],
})
export class GenerationsModule { }
