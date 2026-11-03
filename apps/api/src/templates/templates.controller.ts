import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Request,
  UseGuards
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import {
  createTemplateSchema,
  publishTemplateSchema,
  updateTemplateSchema,
  type CreateTemplateInput,
  type PublishTemplateInput,
  type UpdateTemplateInput,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { Roles, RolesGuard } from "../auth/roles.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { TemplatesService } from "./templates.service.js";

@Controller("admin/templates")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN", "TEMPLATE_EDITOR")
export class TemplatesController {
  constructor(private readonly templatesService: TemplatesService) {}

  @Get()
  @ApiOperation({ summary: "List all templates" })
  async getAll() {
    return this.templatesService.getAllTemplates();
  }

  @Get(":id")
  @ApiOperation({ summary: "Get template by ID" })
  async getTemplate(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.templatesService.getTemplate(id);
  }

  @Post()
  @ApiOperation({ summary: "Create template" })
  async create(
    @Body(new ZodValidationPipe(createTemplateSchema)) dto: CreateTemplateInput,
  ) {
    return this.templatesService.createTemplate(dto.createdBy || "system", dto);
  }

  @Put(":id")
  @ApiOperation({ summary: "Update template (draft only)" })
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateTemplateSchema)) dto: UpdateTemplateInput,
  ) {
    return this.templatesService.updateTemplate(id, dto);
  }

  @Delete(":id")
  @ApiOperation({ summary: "Delete template (drafts only)" })
  async delete(@Param("id", new ParseUUIDPipe()) id: string) {
    await this.templatesService.deleteTemplate(id);
    return { message: "Template deleted" };
  }

  @Post(":id/publish")
  @ApiOperation({ summary: "Publish template" })
  async publish(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(publishTemplateSchema)) dto: PublishTemplateInput,
  ) {
    return this.templatesService.publishTemplate(id, dto);
  }

  @Post(":id/unpublish")
  @ApiOperation({ summary: "Unpublish template" })
  async unpublish(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.templatesService.unpublishTemplate(id);
  }

  @Post(":id/versions")
  @ApiOperation({
    summary: "Create a new draft version cloned from the published version",
  })
  async createVersion(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Request() req: { profile: { authUserId: string } },
  ) {
    return this.templatesService.createNewVersion(id, req.profile.authUserId);
  }
}
