import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Query,
  ParseUUIDPipe,
} from "@nestjs/common";
import { ModelsService } from "./models.service.js";
import type {
  CreateModelInput,
  PaginatedResponse,
  ProviderModel,
  UpdateModelInput,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { parsePagination } from "../common/pagination.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createModelSchema,
  updateModelSchema,
} from "@repo/shared";

@Controller("admin/models")
@UseGuards(AuthGuard, PermissionsGuard)
export class ModelsController {
  constructor(private readonly modelsService: ModelsService) {}

  @Get()
  @Permissions("models:read")
  async getAll(
    @Query("status") status?: string,
    @Query("mode") mode?: string,
    @Query("provider") provider?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ): Promise<PaginatedResponse<ProviderModel>> {
    const pagination = parsePagination(limit, cursor, 20);
    return this.modelsService.getPage({ status, mode, provider, ...pagination });
  }

  @Get(":id")
  @Permissions("models:read")
  async getById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.modelsService.getById(id);
  }

  @Post()
  @Permissions("settings:manage")
  async create(
    @Body(new ZodValidationPipe(createModelSchema)) dto: CreateModelInput,
  ) {
    return this.modelsService.create(dto);
  }

  @Put(":id")
  @Permissions("settings:manage")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateModelSchema)) dto: UpdateModelInput,
  ) {
    return this.modelsService.update(id, dto);
  }

  @Delete(":id")
  @Permissions("settings:manage")
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    await this.modelsService.delete(id);
    return { message: "Model deleted" };
  }
}
