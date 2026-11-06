import { describe, expect, it } from "vitest";
import {

  Permission,
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  ROLE_PERMISSIONS,
  getNavItemsForRole,
  canAccessPage,
  getRequiredPermission,
} from "./permissions";

describe("Frontend permission mapping", () => {
  it("ADMIN has all permissions", () => {
    const allPerms: Permission[] = [
      "users:read", "users:manage_roles", "users:suspend",
      "templates:read", "templates:create", "templates:update", "templates:publish", "templates:unpublish", "templates:delete",
      "moderation:read", "moderation:action", "moderation:suspend_users",
      "generations:read", "generations:read_all",
      "support:access", "support:credits_grant",
      "settings:manage", "billing:manage", "audit_logs:read",
      "assets:read", "categories:read", "models:read",
    ];
    for (const perm of allPerms) {
      expect(hasPermission("ADMIN", perm)).toBe(true);
    }
  });

  it("TEMPLATE_EDITOR has template permissions but not user management", () => {
    expect(hasPermission("TEMPLATE_EDITOR", "templates:read")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "templates:create")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "templates:update")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "templates:publish")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "templates:unpublish")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "templates:delete")).toBe(false);
    expect(hasPermission("TEMPLATE_EDITOR", "assets:read")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "categories:read")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "models:read")).toBe(true);
    expect(hasPermission("TEMPLATE_EDITOR", "users:read")).toBe(false);
    expect(hasPermission("TEMPLATE_EDITOR", "users:manage_roles")).toBe(false);
    expect(hasPermission("TEMPLATE_EDITOR", "settings:manage")).toBe(false);
    expect(hasPermission("TEMPLATE_EDITOR", "billing:manage")).toBe(false);
  });

  it("MODERATOR has moderation permissions but not template creation", () => {
    expect(hasPermission("MODERATOR", "templates:read")).toBe(true);
    expect(hasPermission("MODERATOR", "moderation:read")).toBe(true);
    expect(hasPermission("MODERATOR", "moderation:action")).toBe(true);
    expect(hasPermission("MODERATOR", "moderation:suspend_users")).toBe(true);
    expect(hasPermission("MODERATOR", "templates:create")).toBe(false);
    expect(hasPermission("MODERATOR", "templates:publish")).toBe(false);
    expect(hasPermission("MODERATOR", "templates:unpublish")).toBe(false);
    expect(hasPermission("MODERATOR", "categories:read")).toBe(true);
    expect(hasPermission("MODERATOR", "models:read")).toBe(true);
    expect(hasPermission("MODERATOR", "users:manage_roles")).toBe(false);
  });

  it("SUPPORT has support permissions but not template or billing management", () => {
    expect(hasPermission("SUPPORT", "users:read")).toBe(true);
    expect(hasPermission("SUPPORT", "generations:read_all")).toBe(true);
    expect(hasPermission("SUPPORT", "support:access")).toBe(true);
    expect(hasPermission("SUPPORT", "support:credits_grant")).toBe(true);
    expect(hasPermission("SUPPORT", "categories:read")).toBe(true);
    expect(hasPermission("SUPPORT", "models:read")).toBe(true);
    expect(hasPermission("SUPPORT", "templates:create")).toBe(false);
    expect(hasPermission("SUPPORT", "templates:unpublish")).toBe(false);
    expect(hasPermission("SUPPORT", "assets:read")).toBe(false);
    expect(hasPermission("SUPPORT", "users:manage_roles")).toBe(false);
    expect(hasPermission("SUPPORT", "billing:manage")).toBe(false);
    expect(hasPermission("SUPPORT", "settings:manage")).toBe(false);
  });

  it("USER has no permissions", () => {
    const allPerms: Permission[] = [
      "users:read", "users:manage_roles", "templates:read", "templates:create",
      "templates:publish", "templates:unpublish",
      "moderation:read", "generations:read_all", "support:access",
      "settings:manage", "billing:manage",
      "assets:read", "categories:read", "models:read",
    ];
    for (const perm of allPerms) {
      expect(hasPermission("USER", perm)).toBe(false);
    }
  });
});

describe("getNavItemsForRole", () => {
  it("TEMPLATE_EDITOR sees Templates and editor pages", () => {
    const items = getNavItemsForRole("TEMPLATE_EDITOR");
    const hrefs = items.map((i) => i.href);
    expect(hrefs).toContain("/admin/templates");
    expect(hrefs).toContain("/admin/templates/new");
    expect(hrefs).toContain("/admin/models");
    expect(hrefs).not.toContain("/admin/accounts");
    expect(hrefs).not.toContain("/admin/settings");
    expect(hrefs).not.toContain("/admin/moderation");
  });

  it("MODERATOR sees Moderation", () => {
    const items = getNavItemsForRole("MODERATOR");
    const hrefs = items.map((i) => i.href);
    expect(hrefs).toContain("/admin/moderation");
    expect(hrefs).toContain("/admin/models");
    expect(hrefs).not.toContain("/admin/templates/new");
    expect(hrefs).not.toContain("/admin/accounts");
  });

  it("SUPPORT sees Support and authorized views", () => {
    const items = getNavItemsForRole("SUPPORT");
    const hrefs = items.map((i) => i.href);
    expect(hrefs).toContain("/admin/support");
    expect(hrefs).toContain("/admin/accounts");
    expect(hrefs).toContain("/admin/models");
    expect(hrefs).not.toContain("/admin/templates/new");
    expect(hrefs).not.toContain("/admin/settings");
  });

  it("ADMIN sees all management sections", () => {
    const items = getNavItemsForRole("ADMIN");
    const hrefs = items.map((i) => i.href);
    expect(hrefs).toContain("/admin");
    expect(hrefs).toContain("/admin/templates");
    expect(hrefs).toContain("/admin/accounts");
    expect(hrefs).toContain("/admin/models");
    expect(hrefs).toContain("/admin/settings");
    expect(items.length).toBeGreaterThan(5);
  });
});

describe("canAccessPage", () => {
  it("allows ADMIN to access all admin pages", () => {
    expect(canAccessPage("ADMIN", "/admin/accounts")).toBe(true);
    expect(canAccessPage("ADMIN", "/admin/settings")).toBe(true);
    expect(canAccessPage("ADMIN", "/admin/billing")).toBe(true);
  });

  it("denies TEMPLATE_EDITOR access to accounts", () => {
    expect(canAccessPage("TEMPLATE_EDITOR", "/admin/accounts")).toBe(false);
  });

  it("allows TEMPLATE_EDITOR access to templates", () => {
    expect(canAccessPage("TEMPLATE_EDITOR", "/admin/templates")).toBe(true);
    expect(canAccessPage("TEMPLATE_EDITOR", "/admin/templates/new")).toBe(true);
  });

  it("allows TEMPLATE_EDITOR and MODERATOR and SUPPORT access to models", () => {
    expect(canAccessPage("TEMPLATE_EDITOR", "/admin/models")).toBe(true);
    expect(canAccessPage("MODERATOR", "/admin/models")).toBe(true);
    expect(canAccessPage("SUPPORT", "/admin/models")).toBe(true);
  });

  it("denies MODERATOR access to template creation", () => {
    expect(canAccessPage("MODERATOR", "/admin/templates/new")).toBe(false);
  });

  it("denies USER access to all admin pages", () => {
    expect(canAccessPage("USER", "/admin/templates")).toBe(false);
    expect(canAccessPage("USER", "/admin")).toBe(false);
    expect(canAccessPage("USER", "/admin/models")).toBe(false);
  });
});

describe("getRequiredPermission", () => {
  it("returns settings:manage for /admin", () => {
    expect(getRequiredPermission("/admin")).toBe("settings:manage");
  });

  it("returns templates:read for /admin/templates", () => {
    expect(getRequiredPermission("/admin/templates")).toBe("templates:read");
  });

  it("returns templates:create for /admin/templates/new", () => {
    expect(getRequiredPermission("/admin/templates/new")).toBe("templates:create");
  });

  it("returns models:read for /admin/models", () => {
    expect(getRequiredPermission("/admin/models")).toBe("models:read");
  });

  it("returns templates:update for /admin/templates/[id]/edit", () => {
    expect(getRequiredPermission("/admin/templates/[id]/edit")).toBe("templates:update");
  });

  it("returns null for unknown paths", () => {
    expect(getRequiredPermission("/dashboard")).toBe(null);
    expect(getRequiredPermission("/")).toBe(null);
  });
});

