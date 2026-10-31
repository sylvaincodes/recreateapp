import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard.js";
import { Roles, RolesGuard } from "../auth/roles.guard.js";
import { createTemplateSchema } from "./template.schemas.js";
import { TemplatesService } from "./templates.service.js";

@Controller("admin/templates")
@UseGuards(AuthGuard, RolesGuard)
export class TemplatesController {
  constructor(private readonly templates: TemplatesService) {}

  @Get()
  @Roles("ADMIN", "TEMPLATE_EDITOR")
  list() {
    return this.templates.list();
  }

  @Get(":id")
  @Roles("ADMIN", "TEMPLATE_EDITOR")
  getById(@Param("id") id: string) {
    return this.templates.getById(id);
  }

  @Post()
  @Roles("ADMIN", "TEMPLATE_EDITOR")
  create(@Body() body: unknown) {
    const parsed = createTemplateSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues
          .map((issue) =>
            issue.path.length > 0
              ? `${issue.path.join(".")}: ${issue.message}`
              : issue.message,
          )
          .join(", "),
      );
    }

    return this.templates.create(parsed.data);
  }
}
