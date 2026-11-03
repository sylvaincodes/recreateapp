import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

const logger = new Logger(FALVerificationService.name);

@Injectable()
export class FALVerificationService {
  constructor(private readonly config: ConfigService) {}

  async verify(
    signature: string | undefined,
    body: Buffer | string,
  ): Promise<boolean> {
    if (!signature) {
      logger.warn("Missing FAL signature header");
      throw new UnauthorizedException("Missing FAL signature");
    }

    const falKey = this.config.get<string>("FAL_KEY");
    if (!falKey) {
      logger.error("FAL_KEY not configured");
      throw new UnauthorizedException("FAL not configured");
    }

    const bodyStr = typeof body === "string" ? body : body.toString("utf8");

    try {
      const crypto = require("node:crypto");
      const hmac = crypto.createHmac("sha256", falKey);
      hmac.update(bodyStr);
      const expected = hmac.digest("hex");

      return this.timingSafeEqual(signature, expected);
    } catch {
      return false;
    }
  }

  private timingSafeEqual(a: string, b: string): boolean {
    const crypto = require("node:crypto");
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  }
}

