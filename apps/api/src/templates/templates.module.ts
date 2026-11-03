import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { TemplatesController } from "./templates.controller.js";
import { PublicTemplatesController } from "./public-templates.controller.js";
import { TemplatesService } from "./templates.service.js";
import { AuditLogsModule } from "../audit-logs/audit-logs.module.js";

@Module({
  imports: [PrismaModule, AuthModule, AuditLogsModule],
  providers: [TemplatesService],
  controllers: [TemplatesController, PublicTemplatesController],
  exports: [TemplatesService],
})
export class TemplatesModule {}
