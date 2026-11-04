import {
  Controller,
  Post,
  Headers,
  Req,
  Logger,
  BadRequestException,
} from "@nestjs/common";
import { FALVerificationService } from "./fal-verification.service.js";
import { GenerationProcessorService } from "../../generations/generation-processor.service.js";

interface FalWebhookHeaders {
  "x-fal-webhook-request-id"?: string;
  "x-fal-webhook-user-id"?: string;
  "x-fal-webhook-timestamp"?: string;
  "x-fal-webhook-signature"?: string;
}

@Controller("api/v1/webhooks/fal")
export class FALController {
  private readonly logger = new Logger(FALController.name);

  constructor(
    private readonly verification: FALVerificationService,
    private readonly generations: GenerationProcessorService,
  ) {}

  @Post()
  async handle(
    @Headers() headers: FalWebhookHeaders,
    @Req() req: { rawBody: Buffer },
  ) {
    const signature = headers["x-fal-webhook-signature"];

    // fal.ai uses ED25519/JWKS signature verification (not HMAC).
    // Raw body bytes are required for verification.
    await this.verification.verify(signature, req.rawBody, headers);

    let payload: any;
    try {
      payload = JSON.parse(req.rawBody.toString("utf8"));
    } catch {
      this.logger.warn("FAL webhook payload is not valid JSON");
      throw new BadRequestException("Invalid payload");
    }

    const { request_id, status, output, error } = payload;

    if (!request_id) {
      this.logger.warn("FAL webhook missing request_id");
      throw new BadRequestException("Missing request_id");
    }

    await this.generations.handleFALWebhook(
      request_id,
      status,
      output,
      error,
    );

    return { status: "ok" };
  }
}
