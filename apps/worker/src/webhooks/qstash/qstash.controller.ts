import {
  Controller,
  Post,
  Headers,
  Req,
  Logger,
  BadRequestException,
} from "@nestjs/common";
import { QStashVerificationService } from "./qstash-verification.service.js";
import { GenerationProcessorService } from "../../generations/generation-processor.service.js";
import { ConfigService } from "@nestjs/config";

@Controller("api/v1/webhooks/qstash")
export class QStashController {
  private readonly logger = new Logger(QStashController.name);
  private readonly callbackUrl: string;

  constructor(
    private readonly verification: QStashVerificationService,
    private readonly generations: GenerationProcessorService,
    private readonly config: ConfigService,
  ) {
    this.callbackUrl =
      this.config.get<string>("QSTASH_CALLBACK_URL") ??
      "http://localhost:4001/api/v1/webhooks/qstash";
  }

  @Post()
  async handle(
    @Headers("upstash-signature") signature: string | undefined,
    @Req() req: { rawBody: Buffer },
  ) {
    const body = req.rawBody;

    // QStash uses JWT signatures verified via Receiver (not HMAC).
    // The URL must match the destination QStash calls exactly.
    await this.verification.verify(signature, body, this.callbackUrl);

    let payload: any;
    try {
      payload =
        typeof body === "string" ? JSON.parse(body) : JSON.parse(body.toString("utf8"));
    } catch {
      this.logger.warn("QStash webhook payload is not valid JSON");
      throw new BadRequestException("Invalid payload");
    }

    const { jobType, generationId } = payload;

    if (!jobType) {
      this.logger.warn("QStash webhook missing jobType");
      throw new BadRequestException("Missing job type");
    }

    // Dispatch to the appropriate generation handler
    switch (jobType) {
      case "generation.submit":
        if (generationId) {
          await this.generations.processSubmit(
            generationId,
            typeof payload.detail === "string" ? payload.detail : undefined,
          );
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
