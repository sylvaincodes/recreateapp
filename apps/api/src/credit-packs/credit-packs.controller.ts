import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  ParseUUIDPipe,
  Req,
  UseGuards,
} from "@nestjs/common";
import { CreditPacksService } from "./credit-packs.service.js";
import {
  type CreateCreditPackInput,
  type UpdateCreditPackInput,
} from "@repo/shared.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { RolesGuard } from "../auth/roles.guard.js";
import { Roles } from "../auth/roles.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import {
  createCreditPackSchema,
  updateCreditPackSchema,
} from "@repo/shared";

@Controller("admin/credit-packs")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class CreditPacksController {
  constructor(private readonly creditPacksService: CreditPacksService) {}

  @Get()
  async getAll() {
    return this.creditPacksService.getAll();
  }

  @Get(":id")
  async getById(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.creditPacksService.getById(id);
  }

  @Post()
  async create(
    @Body(new ZodValidationPipe(createCreditPackSchema)) dto: CreateCreditPackInput,
  ) {
    return this.creditPacksService.create(dto);
  }

  @Put(":id")
  async update(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(updateCreditPackSchema)) dto: UpdateCreditPackInput,
  ) {
    return this.creditPacksService.update(id, dto);
  }
}

@Controller("user/credit-packs")
@UseGuards(AuthGuard)
export class UserCreditPacksController {
  constructor(private readonly creditPacksService: CreditPacksService) {}

  @Get()
  async getAllActive() {
    return this.creditPacksService.getAllActive();
  }

  @Post(":packId/purchase")
  async purchase(
    @Param("packId", new ParseUUIDPipe()) packId: string,
    @Req() req: { user: { id: string } },
  ) {
    return this.creditPacksService.purchase(req.user.id, packId);
  }
}