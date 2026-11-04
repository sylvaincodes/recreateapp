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
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createCreditTierSchema,
  updateCreditTierSchema,
} from "@repo/shared";

@Controller("admin/credit-tiers")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class CreditTiersController {
  constructor(private readonly creditTiersService: CreditTiersService) {}

  @Get()
  async getAll() {
    return this.creditTiersService.getAll();
  }

  @Get(":id")
  async getById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.creditTiersService.getById(id);
  }

  @Post()
  async create(
    @Body(new ZodValidationPipe(createCreditTierSchema)) dto: CreateCreditTierInput,
  ) {
    return this.creditTiersService.create(dto);
  }

  @Put(":id")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateCreditTierSchema)) dto: UpdateCreditTierInput,
  ) {
    return this.creditTiersService.update(id, dto);
  }

  @Delete(":id")
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    await this.creditTiersService.delete(id);
    return { message: "Credit tier deleted" };
  }
}
