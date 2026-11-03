import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { WorkerModule } from "./worker.module.js";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), WorkerModule],
})
export class AppModule {}

