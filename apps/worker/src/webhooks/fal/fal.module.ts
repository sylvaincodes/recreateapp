import { Module } from "@nestjs/common";
import { FALController } from "./fal.controller.js";
import { FALVerificationService } from "./fal-verification.service.js";
import { PrismaModule } from "../../prisma/prisma.module.js";
import { GenerationsModule } from "../../generations/generations.module.js";

@Module({
  imports: [PrismaModule,GenerationsModule],
  providers: [FALVerificationService],
  controllers: [FALController],
  exports: [FALVerificationService],
})
export class FALModule {}

