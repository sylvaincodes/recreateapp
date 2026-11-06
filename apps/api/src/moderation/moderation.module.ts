import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { AuditLogsModule } from "../audit-logs/audit-logs.module.js";
import { ModerationController } from "./moderation.controller.js";
import { ModerationService } from "./moderation.service.js";

@Module({
  imports: [PrismaModule, AuthModule, AuditLogsModule],
  providers: [ModerationService],
  controllers: [ModerationController],
})
export class ModerationModule {}
