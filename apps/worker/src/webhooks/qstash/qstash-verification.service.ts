import {
  Injectable,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Receiver } from "@upstash/qstash";

export interface QStashVerificationResult {
  valid: boolean;
  payload?: string;
}

@Injectable()
export class QStashVerificationService {
  private readonly logger = new Logger(QStashVerificationService.name);
  private readonly receiver: Receiver;

  constructor(private readonly config: ConfigService) {
    const currentSigningKey = this.config.get<string>(
      "QSTASH_CURRENT_SIGNING_KEY",
    );
    const nextSigningKey = this.config.get<string>(
      "QSTASH_NEXT_SIGNING_KEY",
    );

    if (!currentSigningKey && !nextSigningKey) {
      this.logger.error("No QStash signing keys configured");
    }

    this.receiver = new Receiver({
      currentSigningKey,
      nextSigningKey,
    });
  }

  async verify(
    signature: string | undefined,
    body: Buffer | string,
    url: string,
  ): Promise<QStashVerificationResult> {
    if (!signature) {
      this.logger.warn("Missing QStash signature header");
      throw new UnauthorizedException("Missing QStash signature");
    }

    const bodyStr = typeof body === "string" ? body : body.toString("utf8");

    try {
      // QStash uses JWT signatures in the Upstash-Signature header.
      // Receiver.verify validates the JWT using current/next signing keys
      // and checks that the URL matches the destination QStash will call.
      await this.receiver.verify({
        body: bodyStr,
        signature,
        url,
      });

      return { valid: true, payload: bodyStr };
    } catch (error) {
      this.logger.warn(
        `QStash signature verification failed: ${(error as Error).message}`,
      );
      throw new UnauthorizedException("Invalid QStash signature");
    }
  }
}
