import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { resolve } from "node:path";
import { WorkerModule } from "./worker.module.js";


@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: resolve(process.cwd(), ".env"),
    }),
    WorkerModule,
  ],
})
export class AppModule {}
