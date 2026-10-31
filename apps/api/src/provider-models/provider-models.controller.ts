import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard.js";
import { Roles, RolesGuard } from "../auth/roles.guard.js";
import {
  createProviderModelSchema,
  updateProviderModelSchema,
} from "./provider-model.schemas.js";
import { ProviderModelsService } from "./provider-models.service.js";

@Controller("admin/models")
@UseGuards(AuthGuard, RolesGuard)
export class ProviderModelsController {
  constructor(private readonly providerModels: ProviderModelsService) {}

  @Get()
  @Roles("ADMIN", "TEMPLATE_EDITOR")
  list(@Query() query: Record<string, string | undefined>) {
    return this.providerModels.list({
      status: query.status,
      mode: query.mode,
    });
  }

  @Get(":id")
  @Roles("ADMIN", "TEMPLATE_EDITOR")
  getById(@Param("id") id: string) {
    return this.providerModels.getById(id);
  }

  @Post()
  @Roles("ADMIN")
  create(@Body() body: unknown) {
    const parsed = createProviderModelSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.message).join(", "),
      );
    }
    return this.providerModels.create(parsed.data);
  }

  @Patch(":id")
  @Roles("ADMIN")
  update(@Param("id") id: string, @Body() body: unknown) {
    const parsed = updateProviderModelSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues.map((issue) => issue.message).join(", "),
      );
    }
    return this.providerModels.update(id, parsed.data);
  }
}
