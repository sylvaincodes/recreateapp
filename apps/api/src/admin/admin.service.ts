import { Injectable, Logger, NotFoundException, BadRequestException, ForbiddenException } from "@nestjs/common";
import type { AdminStats, AdminUser, Role } from "@repo/shared";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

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

  async changeRole(userId: string, role: Role, actorId: string) {
    const target = await this.prisma.profile.findUnique({
      where: { id: userId },
    });

    if (!target) {
      throw new NotFoundException(`Profile ${userId} not found`);
    }

    if (target.role === role) {
      throw new BadRequestException(`User already has role ${role}`);
    }

    // Self-lockout prevention: an admin cannot remove their own ADMIN role
    // if they are the only remaining admin.
    if (userId === actorId && role !== "ADMIN" && target.role === "ADMIN") {
      const adminCount = await this.prisma.profile.count({
        where: { role: "ADMIN" },
      });
      if (adminCount <= 1) {
        throw new ForbiddenException(
          "Cannot remove your own admin role: you are the only administrator",
        );
      }
    }

    const updated = await this.prisma.profile.update({
      where: { id: userId },
      data: { role },
      select: { id: true, email: true, role: true, status: true },
    });

    await this.auditLogs.log(
      actorId,
      "user.role.change",
      "Profile",
      userId,
      { role: target.role },
      { role },
    );

    this.logger.log(
      `Admin ${actorId} changed user ${userId} role from ${target.role} to ${role}`,
    );

    return updated;
  }
}
