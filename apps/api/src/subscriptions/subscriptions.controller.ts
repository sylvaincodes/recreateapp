import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from "@nestjs/common";
import { SubscriptionsService } from "./subscriptions.service.js";
import {
  type CreateSubscriptionPlanInput,
  type UpdateSubscriptionPlanInput,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createSubscriptionPlanSchema,
  updateSubscriptionPlanSchema,
} from "@repo/shared";

@Controller("admin/subscription-plans")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  async getAllPlans() {
    return this.subscriptionsService.getAllPlans();
  }

  @Get(":id")
  async getPlanById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.subscriptionsService.getPlanById(id);
  }

  @Post()
  async createPlan(
    @Body(new ZodValidationPipe(createSubscriptionPlanSchema)) dto: CreateSubscriptionPlanInput,
  ) {
    return this.subscriptionsService.createPlan(dto);
  }

  @Put(":id")
  async updatePlan(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateSubscriptionPlanSchema)) dto: UpdateSubscriptionPlanInput,
  ) {
    return this.subscriptionsService.updatePlan(id, dto);
  }
}

@Controller("user/subscription")
@UseGuards(AuthGuard)
export class UserSubscriptionController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  async getSubscription(@Req() req: { user: { id: string } }) {
    return this.subscriptionsService.getUserSubscription(req.user.id);
  }

  @Post("grant-monthly")
  async grantMonthlyCredits(@Req() req: { user: { id: string } }) {
    return this.subscriptionsService.grantMonthlyCredits(req.user.id);
  }
}