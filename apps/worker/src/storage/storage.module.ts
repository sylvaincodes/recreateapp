import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";

@Module({
  imports: [PrismaModule],
  exports: [],
})
export class StorageModule {}

