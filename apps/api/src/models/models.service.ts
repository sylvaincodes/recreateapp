import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  isProviderKey,
  type CreateModelInput,
  type PaginatedResponse,
  type ProviderModel,
  type UpdateModelInput,
} from "@repo/shared";
import { toCursorPage } from "../common/pagination.js";

interface GetModelsParams {
  status?: string;
  mode?: string;
  provider?: string;
  limit?: number;
  cursor?: string;
}

@Injectable()
export class ModelsService {
  constructor(private readonly prisma: PrismaService) {}

  private whereFor({
    status,
    mode,
    provider,
  }: GetModelsParams): Prisma.ModelWhereInput {
    const normalizedStatus = status?.toUpperCase();
    const where: Prisma.ModelWhereInput = {};

    if (normalizedStatus === "ACTIVE") {
      where.isActive = true;
    } else if (normalizedStatus === "INACTIVE") {
      where.isActive = false;
    }

    if (mode) {
      where.capabilities = { path: ["mode"], equals: mode };
    }

    const normalizedProvider = provider?.toUpperCase();
    if (normalizedProvider && !isProviderKey(normalizedProvider)) {
      throw new BadRequestException("Invalid provider filter");
    }
    if (normalizedProvider) {
      where.providerKey = normalizedProvider;
    }

    return where;
  }

  async getAll(params?: GetModelsParams): Promise<ProviderModel[]> {
    const models = await this.prisma.model.findMany({
      where: this.whereFor(params ?? {}),
      orderBy: { createdAt: "desc" },
    });
    return models as unknown as ProviderModel[];
  }

  async getPage({
    status,
    mode,
    provider,
    limit = 20,
    cursor,
  }: GetModelsParams = {}): Promise<PaginatedResponse<ProviderModel>> {
    const rows = await this.prisma.model.findMany({
      where: this.whereFor({ status, mode, provider }),
      orderBy: { createdAt: "desc" },
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const page = toCursorPage(rows, limit);
    return {
      items: page.items as unknown as ProviderModel[],
      nextCursor: page.nextCursor,
    };
  }

  async getById(id: string) {
    const model = await this.prisma.model.findUnique({
      where: { id },
    });
    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }
    return model;
  }

  async create(dto: CreateModelInput) {
    const existing = await this.prisma.model.findUnique({
      where: { providerKey_modelId: { providerKey: dto.providerKey, modelId: dto.modelId } },
    });
    if (existing) {
      throw new BadRequestException("Model already exists");
    }
    return this.prisma.model.create({
      data: {
        providerKey: dto.providerKey,
        modelId: dto.modelId,
        displayName: dto.displayName,
        capabilities: dto.capabilities ?? {},
        isActive: dto.isActive ?? true,
      },
    });
  }

  async update(id: string, dto: UpdateModelInput) {
    const model = await this.prisma.model.findUnique({
      where: { id },
    });
    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }
    return this.prisma.model.update({
      where: { id },
      data: {
        ...(dto.providerKey !== undefined ? { providerKey: dto.providerKey } : {}),
        ...(dto.modelId !== undefined ? { modelId: dto.modelId } : {}),
        ...(dto.displayName !== undefined ? { displayName: dto.displayName } : {}),
        ...(dto.capabilities !== undefined ? { capabilities: dto.capabilities } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
  }

  async delete(id: string) {
    const model = await this.prisma.model.findUnique({
      where: { id },
    });
    if (!model) {
      throw new NotFoundException(`Model ${id} not found`);
    }
    // Check if any template versions reference this model
    const templateVersions = await this.prisma.templateVersion.findFirst({
      where: { modelId: id },
    });
    if (templateVersions) {
      throw new BadRequestException("Cannot delete model referenced by template versions");
    }
    return this.prisma.model.delete({ where: { id } });
  }
}
