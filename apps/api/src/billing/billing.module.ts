import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { BillingProviderRegistryService } from "./billing-provider.registry.service.js";
import { StripeBillingProvider } from "./stripe-billing-provider.service.js";
import { PlansController } from "./plans.controller.js";
import { CreditPacksController } from "./credit-packs.controller.js";
import { CheckoutController } from "./checkout.controller.js";
import { PortalController } from "./portal.controller.js";

@Module({
  imports: [PrismaModule, AuthModule],
  providers: [BillingProviderRegistryService, StripeBillingProvider],
  controllers: [PlansController, CreditPacksController, CheckoutController, PortalController],
  exports: [BillingProviderRegistryService],
})
export class BillingModule {}