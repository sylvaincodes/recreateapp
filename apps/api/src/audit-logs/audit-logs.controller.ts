import {
  Controller,
  Get,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuditLogsService } from "./audit-logs.service.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.guard.js";

@Controller("admin/audit-logs")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  async getAll(
    @Query("actor") actor?: string,
    @Query("action") action?: string,
    @Query("entity") entity?: string,
  ) {
    return this.auditLogsService.getAll();
  }
}
