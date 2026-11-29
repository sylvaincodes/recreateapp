import { Module } from "@nestjs/common";
import { PrismaModule } from "./prisma/prisma.module.js";
import { QStashModule } from "./webhooks/qstash/qstash.module.js";
import { FALModule } from "./webhooks/fal/fal.module.js";
import { GenerationsModule } from "./generations/generations.module.js";
import { ProvidersModule } from "./providers/providers.module.js";
import { StorageModule } from "./storage/storage.module.js";
import { CreditsModule } from "./credits/credits.module.js";
import { OutboxModule } from "./outbox/outbox.module.js";
import { HealthModule } from "./health/health.module.js";
import { MonitoringModule } from "./monitoring/monitoring.module.js";
import { ProviderSettingsModule } from "./provider-settings/provider-settings.module.js";
import { VideoProvidersModule } from "./video-providers/video-providers.module.js";

@Module({
  imports: [
    PrismaModule,
    QStashModule,
    FALModule,
    GenerationsModule,
    ProvidersModule,
    StorageModule,
    CreditsModule,
    OutboxModule,
    HealthModule,
    MonitoringModule,
    ProviderSettingsModule,
    VideoProvidersModule,
  ],
})
export class WorkerModule {}

