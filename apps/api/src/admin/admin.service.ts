import { Injectable } from "@nestjs/common";
import type {
  AdminGeneration,
  AdminStats,
  AdminUser,
} from "@repo/shared";
import { PrismaService } from "../prisma/prisma.service.js";

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats(): Promise<AdminStats> {
    const [
      users,
      templates,
      publishedTemplates,
      draftTemplates,
      generations,
      completedGenerations,
      failedGenerations,
      activeGenerations,
      recentGenerations,
      recentTemplates,
    ] = await Promise.all([
      this.prisma.profile.count(),
      this.prisma.template.count(),
      this.prisma.template.count({ where: { status: "PUBLISHED" } }),
      this.prisma.template.count({ where: { status: "DRAFT" } }),
      this.prisma.generation.count(),
      this.prisma.generation.count({ where: { status: "COMPLETED" } }),
      this.prisma.generation.count({ where: { status: "FAILED" } }),
      this.prisma.generation.count({
        where: {
          status: {
            in: ["QUEUED", "PROCESSING"],
          },
        },
      }),
      this.prisma.generation.findMany({
        take: 5,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          status: true,
          createdAt: true,
          userId: true,
          templateId: true,
          templateVersionId: true,
          creditsSpent: true,
          user: { select: { email: true } },
          template: { select: { slug: true } },
          templateVersion: { select: { name: true, modelId: true } },
        },
      }),
      this.prisma.template.findMany({
        take: 5,
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          slug: true,
          status: true,
          updatedAt: true,
          publishedVersion: { select: { name: true } },
          draftVersion: { select: { name: true } },
        },
      }),
    ]);

    return {
      users,
      templates,
      publishedTemplates,
      draftTemplates,
      generations,
      completedGenerations,
      failedGenerations,
      activeGenerations,
      recentGenerations: recentGenerations.map((gen) => ({
        id: gen.id,
        status: gen.status,
        createdAt: gen.createdAt,
        user: { email: gen.user?.email },
        template: { slug: gen.template?.slug },
        templateVersion: {
          name: gen.templateVersion?.name ?? "",
          modelId: gen.templateVersion?.modelId ?? "",
        },
      })),
      recentTemplates: recentTemplates.map((template) => ({
        id: template.id,
        slug: template.slug,
        status: template.status,
        name:
          template.publishedVersion?.name ??
          template.draftVersion?.name ??
          template.slug,
        updatedAt: template.updatedAt,
      })),
    };
  }

  async getAccounts(): Promise<AdminUser[]> {
    const profiles = await this.prisma.profile.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        credits: true,
        createdAt: true,
      },
    });

    return profiles.map((profile) => ({
      ...profile,
      generationsCount: 0,
      uploadsCount: 0,
    }));
  }

  async getGenerations(): Promise<AdminGeneration[]> {
    return this.prisma.generation.findMany({
      take: 50,
      orderBy: { createdAt: "desc" },
      include: {
        outputAsset: true,
        user: { select: { id: true, email: true, role: true } },
        template: { select: { id: true, slug: true } },
        templateVersion: {
          select: {
            name: true,
            modelId: true,
            durationSec: true,
            creditCost: true,
          },
        },
      },
    }).then((generations) =>
      generations.map((gen) => ({
        ...gen,
        templateVersion: gen.templateVersion
          ? {
              ...gen.templateVersion,
              durationSeconds: gen.templateVersion.durationSec,
            }
          : null,
      })),
    );
  }
}
