import { Module } from "@nestjs/common";
import { QStashController } from "./qstash.controller.js";
import { QStashVerificationService } from "./qstash-verification.service.js";
import { PrismaModule } from "../../prisma/prisma.module.js";

@Module({
  imports: [PrismaModule],
  providers: [QStashVerificationService],
  controllers: [QStashController],
  exports: [QStashVerificationService],
})
export class QStashModule {}

