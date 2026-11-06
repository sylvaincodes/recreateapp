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
import { CreditTiersService } from "./credit-tiers.service.js";
import {
  type CreateCreditTierInput,
  type UpdateCreditTierInput,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createCreditTierSchema,
  updateCreditTierSchema,
} from "@repo/shared";

@Controller("admin/credit-tiers")
@UseGuards(AuthGuard, PermissionsGuard)
export class CreditTiersController {
  constructor(private readonly creditTiersService: CreditTiersService) {}

  @Get()
  @Permissions("settings:manage")
  async getAll() {
    return this.creditTiersService.getAll();
  }

  @Get(":id")
  @Permissions("settings:manage")
  async getById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.creditTiersService.getById(id);
  }

  @Post()
  @Permissions("settings:manage")
  async create(
    @Body(new ZodValidationPipe(createCreditTierSchema)) dto: CreateCreditTierInput,
  ) {
    return this.creditTiersService.create(dto);
  }

  @Put(":id")
  @Permissions("settings:manage")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateCreditTierSchema)) dto: UpdateCreditTierInput,
  ) {
    return this.creditTiersService.update(id, dto);
  }

  @Delete(":id")
  @Permissions("settings:manage")
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    await this.creditTiersService.delete(id);
    return { message: "Credit tier deleted" };
  }
}
