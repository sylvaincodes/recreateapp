import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { SupportService } from "./support.service.js";
import { z } from "zod";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";

const grantCreditsSchema = z.object({
  userId: z.string().uuid("Invalid user ID format"),
  amount: z.number().int().positive("Amount must be a positive integer"),
  reason: z.string().min(1, "Reason is required").max(500),
});

type GrantCreditsInput = z.infer<typeof grantCreditsSchema>;

@Controller("admin/support")
@UseGuards(AuthGuard, PermissionsGuard)
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get("users/:id")
  @ApiOperation({ summary: "View a user's profile (support/admin)" })
  @Permissions("users:read")
  async getUserProfile(
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.support.getUserProfile(id);
  }

  @Get("users/:id/generations")
  @ApiOperation({ summary: "View a user's generation history (support/admin)" })
  @Permissions("generations:read_all")
  async getUserGenerations(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query("limit") limit?: string,
  ) {
    return this.support.getUserGenerations(id, limit ? parseInt(limit, 10) : 20);
  }

  @Post("credits/grant")
  @ApiOperation({ summary: "Grant limited support credits to a user" })
  @Permissions("support:credits_grant")
  async grantCredits(
    @Body(new ZodValidationPipe(grantCreditsSchema)) dto: GrantCreditsInput,
    @Request() req: { profile: { id: string } },
  ) {
    return this.support.grantSupportCredits(
      dto.userId,
      dto.amount,
      dto.reason,
      req.profile.id,
    );
  }
}
