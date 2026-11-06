import { describe, expect, it, beforeEach, vi } from "vitest";
import { ModerationService } from "./moderation.service.js";

const mockPrisma = {
  asset: {
    findUnique: vi.fn(),
    update: vi.fn(),
    findMany: vi.fn(),
  },
  profile: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
} as any;

const mockAuditLogs = {
  log: vi.fn().mockResolvedValue(undefined),
} as any;

function makeService() {
  return new ModerationService(mockPrisma, mockAuditLogs);
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("ModerationService.listPendingReports", () => {
  it("returns assets with PENDING moderation status", async () => {
    mockPrisma.asset.findMany.mockResolvedValue([
      {
        id: "asset-1",
        storageKey: "uploads/foo.png",
        kind: "POSTER",
        mimeType: "image/png",
        size: 1024,
        moderationStatus: "PENDING",
        createdAt: new Date(),
        owner: "user-1",
      },
    ]);

    const service = makeService();
    const result = await service.listPendingReports();

    expect(result).toHaveLength(1);
    expect(result[0].moderationStatus).toBe("PENDING");
    expect(result[0].reportedAt).toBeDefined();
  });
});

describe("ModerationService.hideContent", () => {
  it("hides content and logs the audit entry", async () => {
    mockPrisma.asset.findUnique.mockResolvedValue({
      id: "asset-1",
      moderationStatus: "PENDING",
    });
    mockPrisma.asset.update.mockResolvedValue({
      id: "asset-1",
      moderationStatus: "REJECTED",
    });

    const service = makeService();
    const result = await service.hideContent("asset-1", "mod-1", "inappropriate");

    expect(result.moderationStatus).toBe("REJECTED");
    expect(mockAuditLogs.log).toHaveBeenCalledWith(
      "mod-1",
      "content.hide",
      "Asset",
      "asset-1",
      { moderationStatus: "PENDING" },
      { moderationStatus: "REJECTED", reason: "inappropriate" },
    );
  });

  it("throws NotFoundException for missing asset", async () => {
    mockPrisma.asset.findUnique.mockResolvedValue(null);

    const service = makeService();
    await expect(
      service.hideContent("missing", "mod-1"),
    ).rejects.toThrow("not found");
  });
});

describe("ModerationService.suspendUser", () => {
  it("suspends a user and logs the audit entry", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "USER",
      status: "ACTIVE",
    });
    mockPrisma.profile.update.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "USER",
      status: "SUSPENDED",
    });

    const service = makeService();
    const result = await service.suspendUser("user-1", "mod-1", "spam");

    expect(result.status).toBe("SUSPENDED");
    expect(mockAuditLogs.log).toHaveBeenCalledWith(
      "mod-1",
      "user.suspend",
      "Profile",
      "user-1",
      { status: "ACTIVE" },
      { status: "SUSPENDED", reason: "spam" },
    );
  });

  it("rejects suspending an already suspended user", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "user-1",
      status: "SUSPENDED",
    });

    const service = makeService();
    await expect(
      service.suspendUser("user-1", "mod-1"),
    ).rejects.toThrow("already suspended");
  });

  it("restores a suspended user", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "user-1",
      status: "SUSPENDED",
    });
    mockPrisma.profile.update.mockResolvedValue({
      id: "user-1",
      status: "ACTIVE",
    });

    const service = makeService();
    const result = await service.restoreUser("user-1", "mod-1");

    expect(result.status).toBe("ACTIVE");
  });
});
