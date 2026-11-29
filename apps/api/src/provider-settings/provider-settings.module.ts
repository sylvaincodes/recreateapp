import { Module } from "@nestjs/common";
import { AuditLogsModule } from "../audit-logs/audit-logs.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { ProviderCatalogController } from "./provider-catalog.controller.js";
import { ProviderConfigService } from "./provider-config.service.js";
import { ProviderSettingsController } from "./provider-settings.controller.js";
import { ProviderSpendReservationsService } from "./provider-spend-reservations.service.js";

@Module({
  imports: [PrismaModule, AuthModule, AuditLogsModule],
  controllers: [ProviderSettingsController, ProviderCatalogController],
  providers: [ProviderConfigService, ProviderSpendReservationsService],
  exports: [ProviderConfigService, ProviderSpendReservationsService],
})
export class ProviderSettingsModule {}
