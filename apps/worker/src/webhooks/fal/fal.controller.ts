import {
  Controller,
  Post,
  Headers,
  Req,
  Logger,
} from "@nestjs/common";
import { FALVerificationService } from "./fal-verification.service.js";
import { GenerationProcessorService } from "../../generations/generation-processor.service.js";


@Controller("api/v1/webhooks/fal")
export class FALController {

  private readonly logger = new Logger(FALController.name);

  constructor(
    private readonly verification: FALVerificationService,
    private readonly generations: GenerationProcessorService,
  ) {}

  @Post()
  async handle(
    @Headers("fal-signature") signature: string | undefined,
    @Req() req: any,
  ) {
    const body = req.body as Buffer | string;

    const valid = await this.verification.verify(signature, body);

    if (!valid) {
      this.logger.warn("FAL webhook signature verification failed");
      return { status: "rejected" };
    }

    let payload: any;
    try {
      payload = typeof body === "string" ? JSON.parse(body) : body;
    } catch {
      this.logger.warn("FAL webhook payload is not valid JSON");
      return { status: "invalid_payload" };
    }

    const { request_id, status, output, error } = payload;

    if (!request_id) {
      this.logger.warn("FAL webhook missing request_id");
      return { status: "missing_request_id" };
    }

    await this.generations.handleFALWebhook(request_id, status, output, error);

    return { status: "ok" };
  }
}

