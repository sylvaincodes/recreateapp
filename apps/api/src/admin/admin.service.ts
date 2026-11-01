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
      recentTemplates,
    ] = await Promise.all([
      this.prisma.profile.count(),
      this.prisma.template.count(),
      this.prisma.template.count({ where: { status: "PUBLISHED" } }),
      this.prisma.template.count({ where: { status: "DRAFT" } }),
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
      generations: 0,
      completedGenerations: 0,
      failedGenerations: 0,
      activeGenerations: 0,
      recentGenerations: [],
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
    return [];
  }
}
