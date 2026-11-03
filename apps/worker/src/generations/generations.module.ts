import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { GenerationProcessorService } from "./generation-processor.service.js";
import { ProvidersModule } from "../providers/providers.module.js";
import { CreditsModule } from "../credits/credits.module.js";
import { OutboxModule } from "../outbox/outbox.module.js";
import { StorageModule } from "../storage/storage.module.js";

@Module({
  imports: [PrismaModule, ProvidersModule, CreditsModule, OutboxModule,StorageModule],
  providers: [GenerationProcessorService],
  exports: [GenerationProcessorService],
})
export class GenerationsModule {}

