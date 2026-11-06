import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { SubscriptionsController, UserSubscriptionController } from "./subscriptions.controller.js";
import { SubscriptionsService } from "./subscriptions.service.js";

@Module({
  imports: [PrismaModule, AuthModule],
  providers: [SubscriptionsService],
  controllers: [SubscriptionsController, UserSubscriptionController],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
