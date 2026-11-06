import { describe, expect, it } from "vitest";
import {
  Role,
  Permission,
  ALL_PERMISSIONS,
  ROLE_PERMISSIONS,
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
} from "@repo/shared";

describe("Role permission mapping", () => {
  it("ADMIN has all permissions", () => {
    for (const perm of ALL_PERMISSIONS) {
      expect(hasPermission(Role.ADMIN, perm)).toBe(true);
    }
    expect(ROLE_PERMISSIONS[Role.ADMIN].length).toBe(ALL_PERMISSIONS.length);
  });

  it("TEMPLATE_EDITOR has template permissions only", () => {
    const editorPerms = ROLE_PERMISSIONS[Role.TEMPLATE_EDITOR];
    expect(editorPerms).toContain("templates:read");
    expect(editorPerms).toContain("templates:create");
    expect(editorPerms).toContain("templates:update");
    expect(editorPerms).toContain("templates:publish");
    expect(editorPerms).toContain("templates:unpublish");
    expect(editorPerms).toContain("assets:read");
    expect(editorPerms).toContain("categories:read");
    expect(editorPerms).toContain("models:read");
    expect(editorPerms).not.toContain("templates:delete");
    expect(editorPerms).not.toContain("users:read");
    expect(editorPerms).not.toContain("users:manage_roles");
    expect(editorPerms).not.toContain("settings:manage");
    expect(editorPerms).not.toContain("billing:manage");
    expect(editorPerms).not.toContain("moderation:read");
    expect(editorPerms).not.toContain("support:access");
  });

  it("MODERATOR has moderation and read-only template permissions", () => {
    const modPerms = ROLE_PERMISSIONS[Role.MODERATOR];
    expect(modPerms).toContain("templates:read");
    expect(modPerms).toContain("moderation:read");
    expect(modPerms).toContain("moderation:action");
    expect(modPerms).toContain("moderation:suspend_users");
    expect(modPerms).toContain("generations:read_all");
    expect(modPerms).toContain("categories:read");
    expect(modPerms).toContain("models:read");
    expect(modPerms).not.toContain("templates:create");
    expect(modPerms).not.toContain("templates:update");
    expect(modPerms).not.toContain("templates:publish");
    expect(modPerms).not.toContain("templates:unpublish");
    expect(modPerms).not.toContain("templates:delete");
    expect(modPerms).not.toContain("users:manage_roles");
    expect(modPerms).not.toContain("billing:manage");
    expect(modPerms).not.toContain("support:access");
  });

  it("SUPPORT has support and read-only user/generation permissions", () => {
    const supportPerms = ROLE_PERMISSIONS[Role.SUPPORT];
    expect(supportPerms).toContain("users:read");
    expect(supportPerms).toContain("generations:read_all");
    expect(supportPerms).toContain("support:access");
    expect(supportPerms).toContain("support:credits_grant");
    expect(supportPerms).toContain("categories:read");
    expect(supportPerms).toContain("models:read");
    expect(supportPerms).not.toContain("users:manage_roles");
    expect(supportPerms).not.toContain("templates:read");
    expect(supportPerms).not.toContain("templates:create");
    expect(supportPerms).not.toContain("templates:unpublish");
    expect(supportPerms).not.toContain("settings:manage");
    expect(supportPerms).not.toContain("billing:manage");
    expect(supportPerms).not.toContain("moderation:read");
    expect(supportPerms).not.toContain("assets:read");
  });

  it("USER has no permissions", () => {
    const userPerms = ROLE_PERMISSIONS[Role.USER];
    expect(userPerms.length).toBe(0);
    for (const perm of ALL_PERMISSIONS) {
      expect(hasPermission(Role.USER, perm)).toBe(false);
    }
  });
});

describe("hasPermission", () => {
  it("returns true for ADMIN on any permission", () => {
    for (const perm of ALL_PERMISSIONS) {
      expect(hasPermission(Role.ADMIN, perm)).toBe(true);
    }
  });

  it("returns false for unknown permission on any role", () => {
    expect(hasPermission(Role.ADMIN, "unknown:perm" as Permission)).toBe(false);
  });
});

describe("hasAnyPermission", () => {
  it("returns true if role has any of the permissions", () => {
    expect(hasAnyPermission(Role.TEMPLATE_EDITOR, ["templates:read", "users:manage_roles"])).toBe(true);
    expect(hasAnyPermission(Role.TEMPLATE_EDITOR, ["users:manage_roles", "settings:manage"])).toBe(false);
  });

  it("returns false for empty permissions array", () => {
    expect(hasAnyPermission(Role.ADMIN, [])).toBe(false);
  });
});

describe("hasAllPermissions", () => {
  it("returns true if role has all permissions", () => {
    expect(hasAllPermissions(Role.ADMIN, ["templates:read", "templates:create", "users:read"])).toBe(true);
    expect(hasAllPermissions(Role.TEMPLATE_EDITOR, ["templates:read", "templates:create"])).toBe(true);
  });

  it("returns false if role is missing any permission", () => {
    expect(hasAllPermissions(Role.TEMPLATE_EDITOR, ["templates:read", "users:manage_roles"])).toBe(false);
    expect(hasAllPermissions(Role.MODERATOR, ["templates:read", "templates:create"])).toBe(false);
  });

  it("returns true for empty permissions array", () => {
    expect(hasAllPermissions(Role.USER, [])).toBe(true);
  });
});
