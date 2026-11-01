import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async getAll() {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
    });
  }

  async log(
    actor: string,
    action: string,
    entity: string,
    entityId: string,
    before?: Record<string, any>,
    after?: Record<string, any>,
  ) {
    return this.prisma.auditLog.create({
      data: {
        actor,
        action,
        entity,
        entityId,
        before,
        after,
      },
    });
  }
}
