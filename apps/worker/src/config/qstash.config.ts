import { ConfigService } from "@nestjs/config";

export interface QStashConfig {
  url: string;
  token: string;
  currentSigningKey: string | undefined;
  nextSigningKey: string | undefined;
}

export function getQStashConfig(config: ConfigService): QStashConfig {
  return {
    url: config.get<string>("QSTASH_URL")!,
    token: config.get<string>("QSTASH_TOKEN")!,
    currentSigningKey: config.get<string>("QSTASH_CURRENT_SIGNING_KEY"),
    nextSigningKey: config.get<string>("QSTASH_NEXT_SIGNING_KEY"),
  };
}

