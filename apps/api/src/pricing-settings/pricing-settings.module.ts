import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { PricingSettingsController } from "./pricing-settings.controller.js";
import { PricingSettingsService } from "./pricing-settings.service.js";

@Module({
  imports: [PrismaModule, AuthModule],
  providers: [PricingSettingsService],
  controllers: [PricingSettingsController],
  exports: [PricingSettingsService],
})
export class PricingSettingsModule {}
