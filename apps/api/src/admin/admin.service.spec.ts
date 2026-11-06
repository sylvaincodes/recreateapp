import { describe, expect, it, beforeEach, vi } from "vitest";
import { AdminService } from "./admin.service.js";

const mockPrisma = {
  profile: {
    findUnique: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
  },
} as any;

const mockAuditLogs = {
  log: vi.fn().mockResolvedValue(undefined),
} as any;

function makeService() {
  return new AdminService(mockPrisma, mockAuditLogs);
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe("AdminService.changeRole", () => {
  it("changes a user's role and logs the audit entry", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "USER",
      status: "ACTIVE",
    });
    mockPrisma.profile.update.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "TEMPLATE_EDITOR",
      status: "ACTIVE",
    });

    const service = makeService();
    const result = await service.changeRole("user-1", "TEMPLATE_EDITOR", "admin-1");

    expect(result.role).toBe("TEMPLATE_EDITOR");
    expect(mockPrisma.profile.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { role: "TEMPLATE_EDITOR" },
      select: { id: true, email: true, role: true, status: true },
    });
    expect(mockAuditLogs.log).toHaveBeenCalledWith(
      "admin-1",
      "user.role.change",
      "Profile",
      "user-1",
      { role: "USER" },
      { role: "TEMPLATE_EDITOR" },
    );
  });

  it("rejects changing to the same role", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "user-1",
      email: "user@example.com",
      role: "USER",
      status: "ACTIVE",
    });

    const service = makeService();
    await expect(
      service.changeRole("user-1", "USER", "admin-1"),
    ).rejects.toThrow("already has role USER");
  });

  it("throws NotFoundException for missing user", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue(null);

    const service = makeService();
    await expect(
      service.changeRole("missing", "ADMIN", "admin-1"),
    ).rejects.toThrow("not found");
  });

  it("prevents self-lockout when removing the only admin role", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "ADMIN",
      status: "ACTIVE",
    });
    mockPrisma.profile.count.mockResolvedValue(1);

    const service = makeService();
    await expect(
      service.changeRole("admin-1", "USER", "admin-1"),
    ).rejects.toThrow("only administrator");
  });

  it("allows self-demotion when other admins exist", async () => {
    mockPrisma.profile.findUnique.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "ADMIN",
      status: "ACTIVE",
    });
    mockPrisma.profile.count.mockResolvedValue(2);
    mockPrisma.profile.update.mockResolvedValue({
      id: "admin-1",
      email: "admin@example.com",
      role: "USER",
      status: "ACTIVE",
    });

    const service = makeService();
    const result = await service.changeRole("admin-1", "USER", "admin-1");

    expect(result.role).toBe("USER");
  });
});
