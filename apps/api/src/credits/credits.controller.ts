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
  creditPurchaseSchema,
  type CreditAdjustInput,
  type CreditPurchaseInput,
} from "./credits.schemas.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { Roles, RolesGuard } from "../auth/roles.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";

@Controller("credits")
@UseGuards(AuthGuard)
export class CreditsController {
  constructor(private readonly credits: CreditsService) {}

  @Get("balance")
  @ApiOperation({ summary: "Get current user's credit balance" })
  async getBalance(
    @Request() req: { profile: { authUserId: string } },
  ) {
    return this.credits.getBalance(req.profile.authUserId);
  }

  @Post("purchase")
  @ApiOperation({ summary: "Purchase additional credits" })
  async purchase(
    @Request() req: { profile: { authUserId: string } },
    @Body(new ZodValidationPipe(creditPurchaseSchema)) dto: CreditPurchaseInput,
  ) {
    return this.credits.purchaseCredits({
      userId: req.profile.authUserId,
      amount: dto.amount,
    });
  }

  @Get("ledger")
  @ApiOperation({ summary: "Get current user's credit transaction ledger" })
  async getLedger(
    @Request() req: { profile: { authUserId: string } },
    @Query("limit") limit?: string,
  ) {
    return this.credits.getLedger(
      req.profile.authUserId,
      limit ? parseInt(limit, 10) : 50,
    );
  }
}

@Controller("admin/credits")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class AdminCreditsController {
  constructor(private readonly credits: CreditsService) {}

  @Post("adjust")
  @ApiOperation({ summary: "Adjust a user's credit balance (admin)" })
  async adjust(
    @Request() req: { profile: { authUserId: string } },
    @Body(new ZodValidationPipe(creditAdjustSchema)) dto: CreditAdjustInput,
  ) {
    return this.credits.adjustCredits({
      userId: dto.userId,
      amount: dto.amount,
      reason: dto.reason,
      actorId: req.profile.authUserId,
    });
  }
}
