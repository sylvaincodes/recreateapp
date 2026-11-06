import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Request,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { AuthGuard } from "../auth/auth.guard.js";
import { Roles, RolesGuard } from "../auth/roles.guard.js";
import { ModerationService } from "./moderation.service.js";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";

const hideContentSchema = z.object({
  reason: z.string().optional(),
});

type HideContentInput = z.infer<typeof hideContentSchema>;

const suspendUserSchema = z.object({
  reason: z.string().optional(),
});

type SuspendUserInput = z.infer<typeof suspendUserSchema>;

@Controller("admin/moderation")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN", "MODERATOR")
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get("reports")
  @ApiOperation({ summary: "List content pending moderation review" })
  listReports() {
    return this.moderation.listPendingReports();
  }

  @Post("content/:id/hide")
  @ApiOperation({ summary: "Hide inappropriate content (moderator/admin)" })
  async hideContent(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(hideContentSchema)) dto: HideContentInput,
    @Request() req: { profile: { id: string } },
  ) {
    return this.moderation.hideContent(id, req.profile.id, dto.reason);
  }

  @Post("users/:id/suspend")
  @ApiOperation({ summary: "Suspend a user account (moderator/admin)" })
  async suspendUser(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(suspendUserSchema)) dto: SuspendUserInput,
    @Request() req: { profile: { id: string } },
  ) {
    return this.moderation.suspendUser(id, req.profile.id, dto.reason);
  }

  @Post("users/:id/restore")
  @ApiOperation({ summary: "Restore a suspended user account (moderator/admin)" })
  async restoreUser(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(suspendUserSchema)) dto: SuspendUserInput,
    @Request() req: { profile: { id: string } },
  ) {
    return this.moderation.restoreUser(id, req.profile.id, dto.reason);
  }
}
