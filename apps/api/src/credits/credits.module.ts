import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { AuditLogsModule } from "../audit-logs/audit-logs.module.js";
import { CreditsController, AdminCreditsController } from "./credits.controller.js";
import { CreditsService } from "./credits.service.js";

@Module({
  imports: [PrismaModule, AuthModule, AuditLogsModule],
  providers: [CreditsService],
  controllers: [CreditsController, AdminCreditsController],
  exports: [CreditsService],
})
export class CreditsModule {}
