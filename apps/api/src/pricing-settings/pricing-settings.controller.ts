import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  UseGuards,
  ParseUUIDPipe,
  Param,
} from "@nestjs/common";
import { PricingSettingsService } from "./pricing-settings.service.js";
import {
  type CreatePricingSettingsInput,
  type UpdatePricingSettingsInput,
  type PlatformPricingSettings,
} from "@repo/shared";
import { AuthGuard } from "../auth/auth.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { createPricingSettingsSchema, updatePricingSettingsSchema } from "@repo/shared";

@Controller("admin/pricing-settings")
@UseGuards(AuthGuard, PermissionsGuard)
export class PricingSettingsController {
  constructor(private readonly pricingSettings: PricingSettingsService) {}

  @Get("current")
  @Permissions("settings:manage")
  async getCurrent() {
    return this.pricingSettings.getCurrent();
  }

  @Get()
  @Permissions("settings:manage")
  async getAll() {
    return this.pricingSettings.getAll();
  }

  @Post()
  @Permissions("settings:manage")
  async create(@Body(new ZodValidationPipe(createPricingSettingsSchema)) dto: CreatePricingSettingsInput) {
    return this.pricingSettings.create(dto);
  }

  @Put(":id")
  @Permissions("settings:manage")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updatePricingSettingsSchema)) dto: UpdatePricingSettingsInput,
  ) {
    return this.pricingSettings.update(id, dto);
  }
}
