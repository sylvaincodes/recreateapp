import { Module } from "@nestjs/common";
import { ConfigService, ConfigModule as NestConfigModule } from "@nestjs/config";
import {
  createVideoProviderRegistry,
  FalVideoAdapter,
  type VideoProviderRegistry,
} from "@repo/shared/video";

export const VIDEO_PROVIDER_REGISTRY = Symbol("VIDEO_PROVIDER_REGISTRY");

export function createApiVideoProviderRegistry(
  falKey: string | undefined,
): VideoProviderRegistry {
  return createVideoProviderRegistry([
    new FalVideoAdapter({ credentials: falKey, providerKey: "FAL" }),
  ]);
}

@Module({
  imports: [NestConfigModule],
  providers: [
    {
      provide: VIDEO_PROVIDER_REGISTRY,
      inject: [ConfigService],
      useFactory: (config: ConfigService): VideoProviderRegistry =>
        createApiVideoProviderRegistry(config.get<string>("FAL_KEY")),
    },
  ],
  exports: [VIDEO_PROVIDER_REGISTRY],
})
export class VideoProvidersModule {}
