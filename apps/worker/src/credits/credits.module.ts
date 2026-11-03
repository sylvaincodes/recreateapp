import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { CreditsService } from "./credits.service.js";

@Module({
  imports: [PrismaModule],
  providers: [CreditsService],
  exports: [CreditsService],
})
export class CreditsModule {}

