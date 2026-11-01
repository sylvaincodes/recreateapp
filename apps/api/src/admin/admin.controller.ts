import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { AuthGuard } from "../auth/auth.guard.js";
import { Roles, RolesGuard } from "../auth/roles.guard.js";
import { AdminService } from "./admin.service.js";

@Controller("admin")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get("stats")
  @ApiOperation({ summary: "Get admin dashboard statistics" })
  getStats() {
    return this.adminService.getStats();
  }

  @Get("accounts")
  @ApiOperation({ summary: "List user accounts" })
  getAccounts() {
    return this.adminService.getAccounts();
  }

  @Get("generations")
  @ApiOperation({ summary: "List generation jobs" })
  getGenerations() {
    return this.adminService.getGenerations();
  }
}
