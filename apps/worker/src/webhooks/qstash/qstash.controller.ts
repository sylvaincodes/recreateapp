import {
  Controller,
  Post,
  Headers,
  Req,
  Logger,
} from "@nestjs/common";
import { QStashVerificationService } from "./qstash-verification.service.js";
import { GenerationProcessorService } from "../../generations/generation-processor.service.js";
import { OutboxDispatcherService } from "../../outbox/outbox-dispatcher.service.js";


@Controller("api/v1/webhooks/qstash")
export class QStashController {

  private readonly logger = new Logger(QStashController.name);

  constructor(
    private readonly verification: QStashVerificationService,
    private readonly outbox: OutboxDispatcherService,
    private readonly generations: GenerationProcessorService,
  ) {}

  @Post()
  async handle(
    @Headers("upstash-signature") signature: string | undefined,
    @Req() req: any,
  ) {
    const body = req.body as Buffer | string;

    const verified = await this.verification.verify(signature, body);

    if (!verified.valid) {
      this.logger.warn("QStash webhook signature verification failed");
      return { status: "rejected" };
    }

    let payload: any;
    try {
      payload = typeof verified.payload === "string" ? JSON.parse(verified.payload) : verified.payload;
    } catch {
      this.logger.warn("QStash webhook payload is not valid JSON");
      return { status: "invalid_payload" };
    }

    const { jobType, generationId } = payload;

    if (!jobType) {
      this.logger.warn("QStash webhook missing jobType");
      return { status: "missing_job_type" };
    }

    // Acknowledge delivery immediately (idempotent - OutboxEvent marks it as published)
    // await this.outbox.markPublished(jobType, generationId);

    // Dispatch to the appropriate generation handler
    switch (jobType) {
      case "generation.submit":
        if (generationId) {
          await this.generations.processSubmit(generationId);
        }
        break;
      case "generation.poll":
        if (generationId) {
          await this.generations.processPoll(generationId);
        }
        break;
      case "generation.finalize":
        if (generationId) {
          await this.generations.processFinalize(generationId);
        }
        break;
      default:
        this.logger.warn(`Unknown job type: ${jobType}`);
    }

    return { status: "ok" };
  }
}

