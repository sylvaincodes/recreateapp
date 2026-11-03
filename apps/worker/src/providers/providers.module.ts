import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { ProvidersService } from "./providers.service.js";

@Module({
  imports: [PrismaModule],
  providers: [ProvidersService],
  exports: [ProvidersService],
})
export class ProvidersModule {}

