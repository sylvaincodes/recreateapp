import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { GenerationProcessorService } from "./generation-processor.service.js";
import { ProvidersModule } from "../providers/providers.module.js";
import { CreditsModule } from "../credits/credits.module.js";
import { OutboxModule } from "../outbox/outbox.module.js";
import { StorageModule } from "../storage/storage.module.js";
import { ProviderSettingsModule } from "../provider-settings/provider-settings.module.js";

@Module({
  imports: [
    PrismaModule,
    ProvidersModule,
    CreditsModule,
    OutboxModule,
    StorageModule,
    ProviderSettingsModule,
  ],
  providers: [GenerationProcessorService],
  exports: [GenerationProcessorService],
})
export class GenerationsModule {}

