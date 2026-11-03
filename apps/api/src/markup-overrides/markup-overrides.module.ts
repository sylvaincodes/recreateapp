import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { MarkupOverridesController } from "./markup-overrides.controller.js";
import { MarkupOverridesService } from "./markup-overrides.service.js";

@Module({
  imports: [PrismaModule, AuthModule],
  providers: [MarkupOverridesService],
  controllers: [MarkupOverridesController],
  exports: [MarkupOverridesService],
})
export class MarkupOverridesModule {}
