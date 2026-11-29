import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Request,
  UseGuards,
} from "@nestjs/common";
import {
  providerConfigUpdateSchema,
  providerKeySchema,
  type ProviderConfigUpdateInput,
} from "@repo/shared";
import type { ProviderKey } from "@repo/shared/video";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { ProviderConfigService } from "./provider-config.service.js";

@Controller("admin/providers")
@UseGuards(AuthGuard, PermissionsGuard)
export class ProviderSettingsController {
  constructor(private readonly configs: ProviderConfigService) {}

  @Get()
  @Permissions("providers:manage")
  list() {
    return this.configs.list();
  }

  @Patch(":provider")
  @Permissions("providers:manage")
  update(
    @Param("provider", new ZodValidationPipe(providerKeySchema))
    provider: ProviderKey,
    @Body(new ZodValidationPipe(providerConfigUpdateSchema))
    input: ProviderConfigUpdateInput,
    @Request() req: { profile: { id: string } },
  ) {
    return this.configs.update(provider, input, req.profile.id);
  }
}
