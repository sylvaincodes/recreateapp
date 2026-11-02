import { Injectable, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  CreateModelInput,
  UpdateModelInput,
  ProviderModelResponse,
} from "@repo/shared";

@Injectable()
export class ModelsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAll(params?: { status?: string; mode?: string }) {
    const status = params?.status?.toUpperCase();
    const models = await this.prisma.model.findMany({
      where:
        status === "ACTIVE"
          ? { isActive: true }
          : status === "INACTIVE"
            ? { isActive: false }
            : undefined,
      orderBy: { createdAt: "desc" },
    });

    if (!params?.mode) return models;

    return models.filter(
      (model) =>
        (model.capabilities as { mode?: string } | null)?.mode === params.mode,
    );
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
