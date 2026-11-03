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

@Module({
  imports: [PrismaModule, AuthModule, CreditsModule, StorageModule, AuditLogsModule, ModelsModule],
  providers: [GenerationsService],
  controllers: [GenerationsController, AdminGenerationsController],
  exports: [GenerationsService],
})
export class GenerationsModule {}
