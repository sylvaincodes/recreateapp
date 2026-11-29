import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { ProviderSpendService } from "./provider-spend.service.js";

@Module({
  imports: [PrismaModule],
  providers: [ProviderSpendService],
  exports: [ProviderSpendService],
})
export class ProviderSettingsModule {}
