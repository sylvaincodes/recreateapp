import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  ParseUUIDPipe,
  UseGuards,
  Request,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { AdminService } from "./admin.service.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { z } from "zod";

const changeRoleSchema = z.object({
  role: z.enum(["USER", "TEMPLATE_EDITOR", "MODERATOR", "SUPPORT", "ADMIN"]),
});

type ChangeRoleInput = z.infer<typeof changeRoleSchema>;

@Controller("admin")
@UseGuards(AuthGuard, PermissionsGuard)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  @Get("stats")
  @ApiOperation({ summary: "Get admin dashboard statistics" })
  @Permissions("settings:manage")
  getStats() {
    return this.adminService.getStats();
  }

  @Get("accounts")
  @ApiOperation({ summary: "List user accounts" })
  @Permissions("users:read")
  getAccounts() {
    return this.adminService.getAccounts();
  }

  @Patch("accounts/:id/role")
  @ApiOperation({ summary: "Change a user's role (admin only)" })
  @Permissions("users:manage_roles")
  async changeRole(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(changeRoleSchema)) dto: ChangeRoleInput,
    @Request() req: { profile: { id: string; role: string } },
  ) {
    return this.adminService.changeRole(id, dto.role, req.profile.id);
  }
}
