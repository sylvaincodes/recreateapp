import { describe, expect, it, beforeEach, vi } from "vitest";
import { SupportService } from "./support.service.js";

const mockPrisma = {
  profile: {
    findUnique: vi.fn(),
  },
} as any;

const mockAuditLogs = {
  log: vi.fn().mockResolvedValue(undefined),
} as any;

const mockCredits = {
  adjustCredits: vi.fn(),
} as any;

function makeService() {
  return new SupportService(mockPrisma, mockAuditLogs, mockCredits);
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("SupportService.getUserProfile", () => {
  it("returns the user profile", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "USER",
      status: "ACTIVE",
      credits: 100,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const service = makeService();
    const result = await service.getUserProfile("user-1");

    expect(result.email).toBe("user@example.com");
    expect(result.role).toBe("USER");
  });

  it("throws NotFoundException for missing user", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(null);

    const service = makeService();
    await expect(
      service.getUserProfile("missing"),
    ).rejects.toThrow("not found");
  });
});

describe("SupportService.getUserGenerations", () => {
  it("returns the user's generations", async () => {
    mockPrisma.generation = {
      findMany: vi.fn().mockResolvedValue([
        {
          id: "gen-1",
          status: "COMPLETED",
          templateId: "tpl-1",
          modelId: "model-1",
          creditsReserved: 10,
          creditsSpent: 10,
          failureReason: null,
          createdAt: new Date(),
          completedAt: new Date(),
        },
      ]),
    } as any;

    const service = makeService();
    const result = await service.getUserGenerations("user-1");

    expect(result).toHaveLength(1);
    expect(result[0].status).toBe("COMPLETED");
  });
});

describe("SupportService.grantSupportCredits", () => {
  it("grants credits within the limit and logs audit", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      credits: 50,
    });
    mockCredits.adjustCredits.mockResolvedValue({
      balance: 100,
      adjusted: 50,
    });

    const service = makeService();
    const result = await service.grantSupportCredits(
      "user-1",
      50,
      "Compensation for outage",
      "support-1",
    );

    expect(result.balance).toBe(100);
    expect(mockCredits.adjustCredits).toHaveBeenCalledWith({
      userId: "user-1",
      amount: 50,
      reason: "Support credit grant: Compensation for outage",
      actorId: "support-1",
    });
    expect(mockAuditLogs.log).toHaveBeenCalledWith(
      "support-1",
      "support.credit.grant",
      "Profile",
      "user-1",
      { credits: 50 },
      { credits: 100, granted: 50, reason: "Compensation for outage" },
    );
  });

  it("rejects grants exceeding the limit", async () => {
    const service = makeService();
    await expect(
      service.grantSupportCredits("user-1", 200, "test", "support-1"),
    ).rejects.toThrow("limited to 50 credits");
  });

  it("rejects non-positive amounts", async () => {
    const service = makeService();
    await expect(
      service.grantSupportCredits("user-1", 0, "test", "support-1"),
    ).rejects.toThrow("must be positive");
  });

  it("throws NotFoundException for missing target user", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(null);

    const service = makeService();
    await expect(
      service.grantSupportCredits("missing", 10, "test", "support-1"),
    ).rejects.toThrow("not found");
  });
});
