import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { ProviderModelsController } from "./provider-models.controller.js";
import { ProviderModelsService } from "./provider-models.service.js";

@Module({
  imports: [AuthModule],
  controllers: [ProviderModelsController],
  providers: [ProviderModelsService],
  exports: [ProviderModelsService],
})
export class ProviderModelsModule {}
