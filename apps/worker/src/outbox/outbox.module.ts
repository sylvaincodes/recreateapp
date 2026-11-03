import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { OutboxEventService } from "./outbox-event.service.js";
import { OutboxDispatcherService } from "./outbox-dispatcher.service.js";
import { QStashClientService } from "./qstash-client.service.js";

@Module({
  imports: [PrismaModule],
  providers: [OutboxEventService, OutboxDispatcherService, QStashClientService],
  exports: [OutboxEventService, OutboxDispatcherService],
})
export class OutboxModule {}

