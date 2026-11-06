import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { AuditLogsModule } from "../audit-logs/audit-logs.module.js";
import { CreditsModule } from "../credits/credits.module.js";
import { SupportController } from "./support.controller.js";
import { SupportService } from "./support.service.js";

@Module({
  imports: [PrismaModule, AuthModule, AuditLogsModule, CreditsModule],
  providers: [SupportService],
  controllers: [SupportController],
})
export class SupportModule {}
