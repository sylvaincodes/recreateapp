import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { AuthGuard } from "../auth/auth.guard.js";
import { parsePagination } from "../common/pagination.js";
import { TemplatesService } from "./templates.service.js";

@Controller("templates")
@UseGuards(AuthGuard)
export class PublicTemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Get()
  @ApiOperation({ summary: "List published templates" })
  async getAll(
    @Query("search") search?: string,
    @Query("categoryId") categoryId?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    const pagination = parsePagination(limit, cursor, 20);
    return this.templatesService.getAllPublishedTemplates({
      search,
      categoryId,
      ...pagination,
    });
  }

  @Get("categories")
  @ApiOperation({ summary: "List categories with published templates" })
  async getCategories() {
    return this.templatesService.getPublishedCategories();
  }

  @Get(":slug")
  @ApiOperation({ summary: "Get published template by slug" })
  async getBySlug(@Param("slug") slug: string) {
    return this.templatesService.getTemplateBySlug(slug);
  }
}
