import { Module } from "@nestjs/common";
import { VideoProvidersModule } from "../video-providers/video-providers.module.js";
import { ProvidersService } from "./providers.service.js";

@Module({
  imports: [VideoProvidersModule],
  providers: [ProvidersService],
  exports: [ProvidersService],
})
export class ProvidersModule {}
