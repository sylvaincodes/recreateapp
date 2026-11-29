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
  parseGenerationStatuses,
  type GenerateVideoRequestInput,
} from "./generations.schemas.js";
import { AuthGuard } from "../auth/auth.guard.js";
import { EmailVerifiedGuard } from "../auth/email-verified.guard.js";
import { Permissions, PermissionsGuard } from "../auth/permissions.guard.js";
import { parsePagination } from "../common/pagination.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";

@Controller("generations")
@UseGuards(AuthGuard, EmailVerifiedGuard)
export class GenerationsController {
  constructor(private readonly generations: GenerationsService) {}

  @Post()
  @ApiOperation({ summary: "Create a video generation (async)" })
  async create(
    @Request() req: {
      profile: { id: string; authUserId: string; role: string };
    },
    @Body(
      new ZodValidationPipe(generateVideoRequestSchema),
    )
    dto: GenerateVideoRequestInput,
  ) {
    const generation = await this.generations.createGeneration({
      userId: req.profile.id,
      authUserId: req.profile.authUserId,
      templateId: dto.templateId,
      inputValues: dto.inputValues,
      idempotencyKey: dto.idempotencyKey,
      role: req.profile.role,
    });

    return generation;
  }

  @Get()
  @ApiOperation({ summary: "List current user's generations" })
  async list(
    @Request() req: { profile: { id: string } },
    @Query("status") status?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    const pagination = parsePagination(limit, cursor, 20);
    return this.generations.getUserGenerations(req.profile.id, {
      statuses: parseGenerationStatuses(status),
      ...pagination,
    });
  }

  @Get("summary")
  @ApiOperation({ summary: "Get current user's generation summary" })
  async summary(@Request() req: { profile: { id: string } }) {
    return this.generations.getUserGenerationsSummary(req.profile.id);
  }

  @Get(":id")
  @ApiOperation({ summary: "Get a generation by ID" })
  async getById(
    @Request() req: { profile: { id: string } },
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.generations.getGeneration(id, req.profile.id);
  }
}

@Controller("admin/generations")
@UseGuards(AuthGuard, PermissionsGuard)
export class AdminGenerationsController {
  constructor(private readonly generations: GenerationsService) {}

  @Get()
  @ApiOperation({ summary: "List all generations (admin)" })
  @Permissions("generations:read_all")
  async listAll(
    @Query("status") status?: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    const pagination = parsePagination(limit, cursor, 20);
    return this.generations.getAllGenerations({
      statuses: parseGenerationStatuses(status),
      ...pagination,
    });
  }
}
