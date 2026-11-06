import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from "@nestjs/common";
import { PricesService } from "./prices.service.js";
import {
  type CreatePriceInput,
  type UpdatePriceInput,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createPriceSchema,
  updatePriceSchema,
} from "@repo/shared";

@Controller("admin/prices")
@UseGuards(AuthGuard, PermissionsGuard)
export class PricesController {
  constructor(private readonly pricesService: PricesService) {}

  @Get()
  @Permissions("settings:manage")
  async getAll() {
    return this.pricesService.getAll();
  }

  @Get(":id")
  @Permissions("settings:manage")
  async getById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.pricesService.getById(id);
  }

  @Post()
  @Permissions("settings:manage")
  async create(
    @Body(new ZodValidationPipe(createPriceSchema)) dto: CreatePriceInput,
  ) {
    return this.pricesService.create(dto);
  }

  @Put(":id")
  @Permissions("settings:manage")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updatePriceSchema)) dto: UpdatePriceInput,
  ) {
    return this.pricesService.update(id, dto);
  }

  @Delete(":id")
  @Permissions("settings:manage")
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    await this.pricesService.delete(id);
    return { message: "Price entries are append-only and cannot be deleted" };
  }
}
