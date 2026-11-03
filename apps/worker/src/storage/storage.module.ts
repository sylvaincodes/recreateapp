import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { OutputStorageService } from "./output-storage.service.js";
import { StorageService } from "./storage.service.js";

@Module({
  imports: [PrismaModule],
  providers: [OutputStorageService, StorageService],
  exports: [OutputStorageService],
})
export class StorageModule {}
