import {
  Controller,
  Get,
  Param,
  UseGuards,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { AuthGuard } from "../auth/auth.guard.js";
import { TemplatesService } from "./templates.service.js";

@Controller("templates")
@UseGuards(AuthGuard)
export class PublicTemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Get()
  @ApiOperation({ summary: "List published templates" })
  async getAll() {
    return this.templatesService.getAllPublishedTemplates();
  }

  @Get(":slug")
  @ApiOperation({ summary: "Get published template by slug" })
  async getBySlug(@Param("slug") slug: string) {
    return this.templatesService.getTemplateBySlug(slug);
  }
}
