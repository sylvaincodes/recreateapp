import {
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

export interface QStashVerificationResult {
  valid: boolean;
  payload?: string;
}

@Injectable()
export class QStashVerificationService {

  private logger = new Logger(QStashVerificationService.name);
  constructor(private readonly config: ConfigService) {}

  async verify(
    signature: string | undefined,
    body: Buffer | string,
  ): Promise<QStashVerificationResult> {
    if (!signature) {
      this.logger.warn("Missing QStash signature header");
      throw new UnauthorizedException("Missing QStash signature");
    }

    const currentSigningKey = this.config.get<string>(
      "QSTASH_CURRENT_SIGNING_KEY",
    );
    const nextSigningKey = this.config.get<string>(
      "QSTASH_NEXT_SIGNING_KEY",
    );

    if (!currentSigningKey && !nextSigningKey) {
      this.logger.error("No QStash signing keys configured");
      throw new UnauthorizedException("QStash not configured");
    }

    const bodyStr = typeof body === "string" ? body : body.toString("utf8");

    try {
      if (currentSigningKey && this.verifySignature(signature, bodyStr, currentSigningKey)) {
        return { valid: true, payload: bodyStr };
      }
      if (nextSigningKey && this.verifySignature(signature, bodyStr, nextSigningKey)) {
        return { valid: true, payload: bodyStr };
      }
    } catch (error) {
      this.logger.warn(`QStash signature verification failed: ${(error as Error).message}`);
    }

    throw new UnauthorizedException("Invalid QStash signature");
  }

  private verifySignature(signature: string, body: string, signingKey: string): boolean {
    try {
      // QStash signatures are HMAC-SHA256 of the body using the signing key
      const crypto = require("node:crypto");
      const hmac = crypto.createHmac("sha256", signingKey);
      hmac.update(body);
      const expected = hmac.digest("base64");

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

