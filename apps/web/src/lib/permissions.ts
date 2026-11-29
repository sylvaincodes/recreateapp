"use client"

import { api } from "@/lib/api"
import type { Me } from "@/lib/api"
import {
  Boxes,
  Cpu,
  Film,
  LayoutDashboard,
  Settings,
  Users,
  Zap,
} from "lucide-react"
import type { Role, Permission } from "@repo/shared"
import {
  hasPermission,
  hasAnyPermission,
  hasAllPermissions,
  ROLE_PERMISSIONS,
} from "@repo/shared"

type NavItem = {
  href: string
  label: string
  icon: React.ComponentType<{ className?: string }>
  permission?: Permission
  exact?: boolean
}

export const ADMIN_NAV_ITEMS: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, permission: "settings:manage", exact: true },
  { href: "/admin/templates", label: "Templates", icon: Film, permission: "templates:read", exact: false },
  { href: "/admin/templates/new", label: "New Template", icon: Film, permission: "templates:create", exact: false },
  { href: "/admin/models", label: "Models", icon: Boxes, permission: "models:read", exact: false },
  { href: "/admin/providers", label: "Providers", icon: Cpu, permission: "providers:manage", exact: false },
  { href: "/admin/generations", label: "Generations", icon: Zap, permission: "generations:read_all", exact: false },
  { href: "/admin/accounts", label: "Accounts", icon: Users, permission: "users:read", exact: false },
  { href: "/admin/support", label: "Support", icon: Users, permission: "support:access", exact: false },
  { href: "/admin/moderation", label: "Moderation", icon: Users, permission: "moderation:read", exact: false },
  { href: "/admin/settings", label: "Settings", icon: Settings, permission: "settings:manage", exact: false },
]

export function getNavItemsForRole(role: string): NavItem[] {
  return ADMIN_NAV_ITEMS.filter((item) => {
    if (!item.permission) return true
    return hasPermission(role as Role, item.permission)
  })
}

export const PAGE_PERMISSIONS: Record<string, Permission | null> = {
  "/admin": "settings:manage",
  "/admin/templates": "templates:read",
  "/admin/templates/new": "templates:create",
  "/admin/models": "models:read",
  "/admin/providers": "providers:manage",
  "/admin/categories": "categories:read",
  "/admin/assets": "assets:read",
  "/admin/generations": "generations:read_all",
  "/admin/accounts": "users:read",
  "/admin/support": "support:access",
  "/admin/moderation": "moderation:read",
  "/admin/settings": "settings:manage",
}

export function getRequiredPermission(pathname: string): Permission | null {
  const exact = PAGE_PERMISSIONS[pathname]
  if (exact) return exact

  if (pathname.startsWith("/admin/templates/") && pathname !== "/admin/templates/new") {
    if (pathname.endsWith("/edit")) return "templates:update"
    return "templates:read"
  }

  return null
}

export function canAccessPage(role: string, pathname: string): boolean {
  const required = getRequiredPermission(pathname)
  if (!required) return true
  return hasPermission(role as Role, required)
}

export interface ProfileWithRole extends Me {
  role: string
}

let cachedProfile: ProfileWithRole | null = null
let cachePromise: Promise<ProfileWithRole | null> | null = null

export async function fetchProfile(): Promise<ProfileWithRole | null> {
  if (cachedProfile) return cachedProfile
  if (cachePromise) return cachePromise

  cachePromise = (async () => {
    try {
      const me = await api.me()
      const profile: ProfileWithRole = {
        ...me,
        role: me.role ?? "USER",
      }
      cachedProfile = profile
      return profile
    } catch {
      cachedProfile = null
      return null
    }
  })()

  return cachePromise
}

export function clearProfileCache() {
  cachedProfile = null
  cachePromise = null
}

export { hasPermission, hasAnyPermission, hasAllPermissions, ROLE_PERMISSIONS }
export type { Role, Permission, NavItem }
