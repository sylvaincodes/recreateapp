import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";


@Injectable()
export class QStashClientService {
  private readonly url: string;
  private readonly token: string | undefined;
  private readonly logger = new Logger(QStashClientService.name);

  constructor(private readonly config: ConfigService) {
    this.url = config.get<string>("QSTASH_URL")!;
    this.token = config.get<string>("QSTASH_TOKEN");
  }

  async publish(jobType: string, payload: Record<string, any>) {
    if (!this.url || !this.token) {
      this.logger.warn("QStash not configured, skipping publish");
      return;
    }

    const callbackUrl = this.config.get<string>(
      "QSTASH_CALLBACK_URL",
      "http://localhost:4001/api/v1/webhooks/qstash",
    );

    const response = await fetch(`${this.url}/publish`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: callbackUrl,
        body: { jobType, ...payload },
        delay: 0,
      }),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new Error(`QStash publish failed: ${response.status} ${text}`);
    }

    return response.json();
  }
}

