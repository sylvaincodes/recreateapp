import { Module } from "@nestjs/common";
import { QStashController } from "./qstash.controller.js";
import { QStashVerificationService } from "./qstash-verification.service.js";
import { PrismaModule } from "../../prisma/prisma.module.js";
import { OutboxModule } from "../../outbox/outbox.module.js";
import { GenerationsModule } from "../../generations/generations.module.js";

@Module({
  imports: [PrismaModule,OutboxModule,GenerationsModule],
  providers: [QStashVerificationService],
  controllers: [QStashController],
  exports: [QStashVerificationService],
})
export class QStashModule {}

