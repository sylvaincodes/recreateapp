import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/api", () => ({
  api: { me: vi.fn() },
}))

import {
  ADMIN_NAV_ITEMS,
  canAccessPage,
  getNavItemsForRole,
  getRequiredPermission,
} from "./permissions"

describe("provider settings permissions", () => {
  it("maps the providers page to providers:manage", () => {
    expect(getRequiredPermission("/admin/providers")).toBe("providers:manage")
  })

  it("shows the nav entry only to roles with providers:manage", () => {
    expect(
      ADMIN_NAV_ITEMS.find((item) => item.href === "/admin/providers"),
    ).toMatchObject({ permission: "providers:manage" })
    expect(
      getNavItemsForRole("ADMIN").some((item) => item.href === "/admin/providers"),
    ).toBe(true)
    expect(
      getNavItemsForRole("TEMPLATE_EDITOR").some(
        (item) => item.href === "/admin/providers",
      ),
    ).toBe(false)
  })

  it("allows only ADMIN to access the providers page", () => {
    expect(canAccessPage("ADMIN", "/admin/providers")).toBe(true)
    for (const role of ["TEMPLATE_EDITOR", "MODERATOR", "SUPPORT", "USER"]) {
      expect(canAccessPage(role, "/admin/providers")).toBe(false)
    }
  })
})
