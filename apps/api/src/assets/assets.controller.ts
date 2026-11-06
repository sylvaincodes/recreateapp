import {
  Controller,
  Get,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from "@nestjs/common";
import { AssetsService } from "./assets.service.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";

@Controller("admin/assets")
@UseGuards(AuthGuard, PermissionsGuard)
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Get()
  @Permissions("settings:manage")
  async getAll() {
    return this.assetsService.getAll();
  }

  @Get(":id")
  @Permissions("settings:manage")
  async getById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.assetsService.getById(id);
  }
}
