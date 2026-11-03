import {
  Injectable,
  Logger,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { OutboxEventService } from "./outbox-event.service.js";
import { QStashClientService } from "./qstash-client.service.js";
import { GenerationProcessorService } from "../generations/generation-processor.service.js";

const DISPATCH_INTERVAL_MS = 2000;
const MAX_ATTEMPTS = 10;

@Injectable()
export class OutboxDispatcherService implements OnModuleInit {
  private readonly workerId = `worker-${process.pid}-${Date.now()}`;
  private logger = new Logger(OutboxDispatcherService.name);
  private _isShuttingDown = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxEventService,
    private readonly qstash: QStashClientService,
    private readonly generations: GenerationProcessorService,
  ) {}

  async onModuleInit() {
    // Recover any events that were locked by a crashed worker
    await this.recoverStaleLocks();

    // Start the dispatch loop (non-blocking)
    void this.dispatchLoop();
  }

  private async recoverStaleLocks() {
    // Unlock events that have been locked for more than 5 minutes
    const staleLocks = await this.prisma.outboxEvent.updateMany({
      where: {
        lockedAt: {
          lt: new Date(Date.now() - 5 * 60 * 1000),
        },
        status: "PENDING",
      },
      data: {
        lockedAt: null,
        lockedBy: null,
      },
    });

    if (staleLocks.count > 0) {
      this.logger.log(`Recovered ${staleLocks.count} stale locked outbox events`);
    }
  }

  private async dispatchLoop() {
    while (!this._isShuttingDown) {
      try {
        await this.dispatchBatch();
      } catch (error) {
        this.logger.error(`Outbox dispatch error: ${(error as Error).message}`);
      }

      await new Promise((resolve) => setTimeout(resolve, DISPATCH_INTERVAL_MS));
    }
  }

  private async dispatchBatch() {
    const pending = await this.outbox.getPendingEvents(10);

    if (pending.length === 0) return;

    // Claim events atomically
    const ids = pending.map((e) => e.id);
    await this.outbox.claimEvents(ids, this.workerId);

    for (const event of pending) {
      try {
        const payload = event.payload;

if (
  payload === null ||
  typeof payload !== "object" ||
  Array.isArray(payload)
) {
  throw new Error(
    `Invalid outbox payload for event ${event.id}: expected a JSON object`,
  );
}

await this.qstash.publish(event.jobType, payload);

        if (!event.generationId) {
  throw new Error(
    `Outbox event ${event.id} has no generationId`,
  );
}

await this.outbox.markPublished(event.jobType, event.generationId);
        this.logger.log(`Published outbox event ${event.id} (${event.jobType})`);
      } catch (error) {
        const attempts = (event.attempts ?? 0) + 1;
        this.logger.error(
          `Outbox event ${event.id} publish failed (attempt ${attempts}): ${(error as Error).message}`,
        );

        if (attempts >= MAX_ATTEMPTS) {
          await this.outbox.markFailed(event.id, false);
          this.logger.error(`Outbox event ${event.id} marked FAILED after ${MAX_ATTEMPTS} attempts`);
        } else {
          const backoffMs = Math.min(1000 * Math.pow(2, attempts), 300000); // max 5 min
          await this.outbox.scheduleRetry(event.id, backoffMs);
        }
      }
    }
  }

  async shutdown() {
    this._isShuttingDown = true;
  }
}

