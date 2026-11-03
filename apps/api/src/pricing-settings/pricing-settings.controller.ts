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
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { createPricingSettingsSchema, updatePricingSettingsSchema } from "@repo/shared";

@Controller("admin/pricing-settings")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class PricingSettingsController {
  constructor(private readonly pricingSettings: PricingSettingsService) {}

  @Get("current")
  async getCurrent() {
    return this.pricingSettings.getCurrent();
  }

  @Get()
  async getAll() {
    return this.pricingSettings.getAll();
  }

  @Post()
  async create(@Body(new ZodValidationPipe(createPricingSettingsSchema)) dto: CreatePricingSettingsInput) {
    return this.pricingSettings.create(dto);
  }

  @Put(":id")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updatePricingSettingsSchema)) dto: UpdatePricingSettingsInput,
  ) {
    return this.pricingSettings.update(id, dto);
  }
}
