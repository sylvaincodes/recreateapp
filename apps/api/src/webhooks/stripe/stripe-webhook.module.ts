import { Module } from "@nestjs/common";
import { PrismaModule } from "../../prisma/prisma.module.js";
import { StripeWebhookController } from "./stripe-webhook.controller.js";
import { BillingWebhookEventService } from "./billing-webhook-event.service.js";
import { BillingModule } from "../../billing/billing.module.js";
import { SubscriptionsModule } from "../../subscriptions/subscriptions.module.js";
import { CreditPacksModule } from "../../credit-packs/credit-packs.module.js";

@Module({
  imports: [PrismaModule, BillingModule, SubscriptionsModule, CreditPacksModule],
  providers: [BillingWebhookEventService],
  controllers: [StripeWebhookController],
  exports: [BillingWebhookEventService],
})
export class StripeWebhookModule {}
