import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { CreditTiersController } from "./credit-tiers.controller.js";
import { CreditTiersService } from "./credit-tiers.service.js";

@Module({
  imports: [PrismaModule, AuthModule],
  providers: [CreditTiersService],
  controllers: [CreditTiersController],
  exports: [CreditTiersService],
})
export class CreditTiersModule {}
