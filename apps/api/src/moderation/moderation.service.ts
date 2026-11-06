import { Injectable, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";

@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async listPendingReports() {
    const assets = await this.prisma.asset.findMany({
      where: { moderationStatus: "PENDING" },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        storageKey: true,
        kind: true,
        mimeType: true,
        size: true,
        moderationStatus: true,
        createdAt: true,
        owner: true,
      },
    });

    return assets.map((asset) => ({
      ...asset,
      reportedAt: asset.createdAt,
    }));
  }

  async hideContent(assetId: string, actorId: string, reason?: string) {
    const asset = await this.prisma.asset.findUnique({
      where: { id: assetId },
    });

    if (!asset) {
      throw new NotFoundException(`Asset ${assetId} not found`);
    }

    const updated = await this.prisma.asset.update({
      where: { id: assetId },
      data: { moderationStatus: "REJECTED" },
    });

    await this.auditLogs.log(
      actorId,
      "content.hide",
      "Asset",
      assetId,
      { moderationStatus: asset.moderationStatus },
      { moderationStatus: "REJECTED", reason },
    );

    this.logger.log(
      `Moderator ${actorId} hid content ${assetId}: ${reason ?? "no reason"}`,
    );

    return updated;
  }

  async suspendUser(userId: string, actorId: string, reason?: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
    });

    if (!profile) {
      throw new NotFoundException(`Profile ${userId} not found`);
    }

    if (profile.status === "SUSPENDED") {
      throw new BadRequestException(`User ${userId} is already suspended`);
    }

    const updated = await this.prisma.profile.update({
      where: { id: userId },
      data: { status: "SUSPENDED" },
      select: { id: true, email: true, role: true, status: true },
    });

    await this.auditLogs.log(
      actorId,
      "user.suspend",
      "Profile",
      userId,
      { status: profile.status },
      { status: "SUSPENDED", reason },
    );

    this.logger.log(
      `Moderator ${actorId} suspended user ${userId}: ${reason ?? "no reason"}`,
    );

    return updated;
  }

  async restoreUser(userId: string, actorId: string, reason?: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { id: userId },
    });

    if (!profile) {
      throw new NotFoundException(`Profile ${userId} not found`);
    }

    if (profile.status !== "SUSPENDED") {
      throw new BadRequestException(`User ${userId} is not suspended`);
    }

    const updated = await this.prisma.profile.update({
      where: { id: userId },
      data: { status: "ACTIVE" },
      select: { id: true, email: true, role: true, status: true },
    });

    await this.auditLogs.log(
      actorId,
      "user.restore",
      "Profile",
      userId,
      { status: profile.status },
      { status: "ACTIVE", reason },
    );

    this.logger.log(
      `Moderator ${actorId} restored user ${userId}: ${reason ?? "no reason"}`,
    );

    return updated;
  }
}
