import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import {
  ReferenceImageUploadController,
  StorageController,
} from "./storage.controller.js";
import { StorageService } from "./storage.service.js";

@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [StorageController, ReferenceImageUploadController],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
