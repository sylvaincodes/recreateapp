import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
  Request,
  Query,
} from "@nestjs/common";
import { ApiOperation } from "@nestjs/swagger";
import { GenerationsService } from "./generations.service.js";
import {
  generateVideoRequestSchema,
  type GenerateVideoRequestInput,
} from "./generations.schemas.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { Roles, RolesGuard } from "../auth/roles.guard.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";

@Controller("generations")
@UseGuards(AuthGuard)
export class GenerationsController {
  constructor(private readonly generations: GenerationsService) {}

  @Post()
  @ApiOperation({ summary: "Create a video generation (async)" })
  async create(
    @Request() req: { profile: { id: string; authUserId: string } },
    @Body(
      new ZodValidationPipe(generateVideoRequestSchema),
    )
    dto: GenerateVideoRequestInput,
  ) {
    const generation = await this.generations.createGeneration({
      userId: req.profile.id,
      templateId: dto.templateId,
      inputValues: dto.inputValues,
      idempotencyKey: dto.idempotencyKey,
    });

    return generation;
  }

  @Get()
  @ApiOperation({ summary: "List current user's generations" })
  async list(
    @Request() req: { profile: { authUserId: string } },
    @Query("status") status?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    return this.generations.getUserGenerations(req.profile.authUserId, {
      status,
      limit: limit ? parseInt(limit, 10) : 20,
      cursor,
    });
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a generation by ID" })
  async getById(
    @Request() req: { profile: { authUserId: string } },
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.generations.getGeneration(id, req.profile.authUserId);
  }
}

@Controller("admin/generations")
@UseGuards(AuthGuard, RolesGuard)
@Roles("ADMIN")
export class AdminGenerationsController {
  constructor(private readonly generations: GenerationsService) {}

  @Get()
  @ApiOperation({ summary: "List all generations (admin)" })
  async listAll(
    @Query("status") status?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    return this.generations.getAllGenerations({
      status,
      limit: limit ? parseInt(limit, 10) : 50,
      cursor,
    });
  }
}
