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
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createMarkupOverrideSchema,
  updateMarkupOverrideSchema,
} from "@repo/shared";

@Controller("admin/model-markup-overrides")
@UseGuards(AuthGuard, PermissionsGuard)
export class MarkupOverridesController {
  constructor(private readonly markupOverrides: MarkupOverridesService) {}

  @Get()
  @Permissions("settings:manage")
  async getAll(@Param("modelId") modelId?: string) {
    return this.markupOverrides.getAll(modelId);
  }

  @Get(":modelId")
  @Permissions("settings:manage")
  async getForModel(@Param("modelId", new ParseUUIDPipe()) modelId: string) {
    return this.markupOverrides.getForModel(modelId);
  }

  @Post()
  @Permissions("settings:manage")
  async create(@Body(new ZodValidationPipe(createMarkupOverrideSchema)) dto: CreateMarkupOverrideInput) {
    return this.markupOverrides.create(dto);
  }

  @Put(":id")
  @Permissions("settings:manage")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateMarkupOverrideSchema)) dto: UpdateMarkupOverrideInput,
  ) {
    return this.markupOverrides.update(id, dto);
  }

  @Delete(":id")
  @Permissions("settings:manage")
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.markupOverrides.delete(id);
  }
}
