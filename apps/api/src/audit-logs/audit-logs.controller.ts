import {
  Controller,
  Get,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuditLogsService } from "./audit-logs.service.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";

@Controller("admin/audit-logs")
@UseGuards(AuthGuard, PermissionsGuard)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @Permissions("audit_logs:read")
  async getAll(
    @Query("actor") actor?: string,
    @Query("action") action?: string,
    @Query("entity") entity?: string,
  ) {
    return this.auditLogsService.getAll();
  }
}
