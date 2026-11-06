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
import { CategoriesService } from "./categories.service.js";
import {
  type CreateCategoryInput,
  type UpdateCategoryInput,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createCategorySchema,
  updateCategorySchema,
} from "@repo/shared";

@Controller("admin/categories")
@UseGuards(AuthGuard, PermissionsGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @Permissions("settings:manage")
  async getAll() {
    return this.categoriesService.getAll();
  }

  @Get(":id")
  @Permissions("settings:manage")
  async getById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.categoriesService.getById(id);
  }

  @Post()
  @Permissions("settings:manage")
  async create(
    @Body(new ZodValidationPipe(createCategorySchema)) dto: CreateCategoryInput,
  ) {
    return this.categoriesService.create(dto);
  }

  @Put(":id")
  @Permissions("settings:manage")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateCategorySchema)) dto: UpdateCategoryInput,
  ) {
    return this.categoriesService.update(id, dto);
  }

  @Delete(":id")
  @Permissions("settings:manage")
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    await this.categoriesService.delete(id);
    return { message: "Category deleted" };
  }
}
