import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { PricesController } from "./prices.controller.js";
import { PricesService } from "./prices.service.js";

@Module({
  imports: [PrismaModule, AuthModule],
  providers: [PricesService],
  controllers: [PricesController],
  exports: [PricesService],
})
export class PricesModule {}
