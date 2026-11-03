import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { CreditPacksController } from "./credit-packs.controller.js";
import { CreditPacksService } from "./credit-packs.service.js";

@Module({
  imports: [PrismaModule, AuthModule],
  providers: [CreditPacksService],
  controllers: [CreditPacksController],
  exports: [CreditPacksService],
})
export class CreditPacksModule {}