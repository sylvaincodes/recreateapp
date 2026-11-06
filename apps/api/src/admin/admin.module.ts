import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { AuditLogsModule } from "../audit-logs/audit-logs.module.js";
import { AdminController } from "./admin.controller.js";
import { AdminService } from "./admin.service.js";

@Module({
  imports: [PrismaModule, AuthModule, AuditLogsModule],
  providers: [AdminService],
  controllers: [AdminController],
})
export class AdminModule {}
