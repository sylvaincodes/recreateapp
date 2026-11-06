import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
  Query,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { CreditsService } from "./credits.service.js";
import {
  creditAdjustSchema,
  type CreditAdjustInput,
} from "./credits.schemas.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { EmailVerifiedGuard } from "../auth/email-verified.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";

@Controller("credits")
@UseGuards(AuthGuard, EmailVerifiedGuard)
export class CreditsController {
  constructor(private readonly credits: CreditsService) {}

  @Get("balance")
  @ApiOperation({ summary: "Get current user's credit balance" })
  async getBalance(
    @Request() req: { profile: { id: string; authUserId: string } },
  ) {
    return this.credits.getBalance(req.profile.id);
  }

  @Get("ledger")
  @ApiOperation({ summary: "Get current user's credit transaction ledger" })
  async getLedger(
    @Request() req: { profile: { id: string } },
    @Query("limit") limit?: string,
  ) {
    return this.credits.getLedger(
      req.profile.id,
      limit ? parseInt(limit, 10) : 50,
    );
  }
}

@Controller("admin/credits")
@UseGuards(AuthGuard, PermissionsGuard)
export class AdminCreditsController {
  constructor(private readonly credits: CreditsService) {}

  @Post("adjust")
  @ApiOperation({ summary: "Adjust a user's credit balance (admin)" })
  @Permissions("billing:manage")
  async adjust(
    @Request() req: { profile: { id: string } },
    @Body(new ZodValidationPipe(creditAdjustSchema)) dto: CreditAdjustInput,
  ) {
    return this.credits.adjustCredits({
      userId: dto.userId,
      amount: dto.amount,
      reason: dto.reason,
      actorId: req.profile.id,
    });
  }
}
