import { Controller, Get, UseGuards } from "@nestjs/common";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import type { ProviderCatalogResponse } from "@repo/shared";
import { ProviderConfigService } from "./provider-config.service.js";

@Controller("providers")
@UseGuards(AuthGuard, PermissionsGuard)
export class ProviderCatalogController {
  constructor(private readonly configs: ProviderConfigService) {}

  @Get("catalog")
  @Permissions("models:read")
  getCatalog(): Promise<ProviderCatalogResponse> {
    return this.configs.getCatalog();
  }
}
