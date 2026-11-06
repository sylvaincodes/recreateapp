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
import { EmailVerifiedGuard } from "../auth/email-verified.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createSubscriptionPlanSchema,
  updateSubscriptionPlanSchema,
} from "@repo/shared";

@Controller("admin/subscription-plans")
@UseGuards(AuthGuard, PermissionsGuard)
export class SubscriptionsController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  @Permissions("billing:manage")
  async getAllPlans() {
    return this.subscriptionsService.getAllPlans();
  }

  @Get(":id")
  @Permissions("billing:manage")
  async getPlanById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.subscriptionsService.getPlanById(id);
  }

  @Post()
  @Permissions("billing:manage")
  async createPlan(
    @Body(new ZodValidationPipe(createSubscriptionPlanSchema)) dto: CreateSubscriptionPlanInput,
  ) {
    return this.subscriptionsService.createPlan(dto);
  }

  @Put(":id")
  @Permissions("billing:manage")
  async updatePlan(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateSubscriptionPlanSchema)) dto: UpdateSubscriptionPlanInput,
  ) {
    return this.subscriptionsService.updatePlan(id, dto);
  }
}

@Controller("user/subscription")
@UseGuards(AuthGuard, EmailVerifiedGuard)
export class UserSubscriptionController {
  constructor(private readonly subscriptionsService: SubscriptionsService) {}

  @Get()
  async getSubscription(@Req() req: { profile: { id: string } }) {
    return this.subscriptionsService.getUserSubscription(req.profile.id);
  }
}
