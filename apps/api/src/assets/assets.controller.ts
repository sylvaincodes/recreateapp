import {
  Controller,
  Get,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from "@nestjs/common";
import { AssetsService } from "./assets.service.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.guard.js";

@Controller("admin/assets")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class AssetsController {
  constructor(private readonly assetsService: AssetsService) {}

  @Get()
  async getAll() {
    return this.assetsService.getAll();
  }

  @Get(":id")
  async getById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.assetsService.getById(id);
  }
}
