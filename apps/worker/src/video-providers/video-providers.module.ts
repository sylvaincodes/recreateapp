import { Module } from "@nestjs/common";
import { ConfigService, ConfigModule as NestConfigModule } from "@nestjs/config";
import {
  createVideoProviderRegistry,
  FalVideoAdapter,
  KieVideoAdapter,
  type VideoProviderRegistry,
} from "@repo/shared/video";

export const VIDEO_PROVIDER_REGISTRY = Symbol("WORKER_VIDEO_PROVIDER_REGISTRY");

export function createWorkerVideoProviderRegistry(
  falKey: string | undefined,
  kieKey: string | undefined,
): VideoProviderRegistry {
  return createVideoProviderRegistry([
    new FalVideoAdapter({ credentials: falKey, providerKey: "FAL" }),
    new KieVideoAdapter({ credentials: kieKey, providerKey: "KIE" }),
  ]);
}

@Module({
  imports: [NestConfigModule],
  providers: [
    {
      provide: VIDEO_PROVIDER_REGISTRY,
      inject: [ConfigService],
      useFactory: (config: ConfigService): VideoProviderRegistry =>
        createWorkerVideoProviderRegistry(
          config.get<string>("FAL_KEY"),
          config.get<string>("KIE_KEY"),
        ),
    },
  ],
  exports: [VIDEO_PROVIDER_REGISTRY],
})
export class VideoProvidersModule {}
