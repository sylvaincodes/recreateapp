import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { BillingProviderRegistryService } from "./billing-provider.registry.service.js";
import { StripeBillingProvider } from "./stripe-billing-provider.service.js";

@Module({
  imports: [PrismaModule],
  providers: [BillingProviderRegistryService, StripeBillingProvider],
  exports: [BillingProviderRegistryService],
})
export class BillingModule {}