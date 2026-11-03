import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from "@nestjs/common";
import { MarkupOverridesService } from "./markup-overrides.service.js";
import {
  type CreateMarkupOverrideInput,
  type UpdateMarkupOverrideInput,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createMarkupOverrideSchema,
  updateMarkupOverrideSchema,
} from "@repo/shared";

@Controller("admin/model-markup-overrides")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class MarkupOverridesController {
  constructor(private readonly markupOverrides: MarkupOverridesService) {}

  @Get()
  async getAll(@Param("modelId") modelId?: string) {
    return this.markupOverrides.getAll(modelId);
  }

  @Get(":modelId")
  async getForModel(@Param("modelId", new ParseUUIDPipe()) modelId: string) {
    return this.markupOverrides.getForModel(modelId);
  }

  @Post()
  async create(@Body(new ZodValidationPipe(createMarkupOverrideSchema)) dto: CreateMarkupOverrideInput) {
    return this.markupOverrides.create(dto);
  }

  @Put(":id")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateMarkupOverrideSchema)) dto: UpdateMarkupOverrideInput,
  ) {
    return this.markupOverrides.update(id, dto);
  }

  @Delete(":id")
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.markupOverrides.delete(id);
  }
}
