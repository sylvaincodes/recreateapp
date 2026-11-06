# Role-Based Access Control (RBAC) and Permissions

This document describes the permission-based RBAC system implemented across the NestJS API and Next.js frontend. Permissions are derived from the existing `Profile.role` enum (`USER`, `TEMPLATE_EDITOR`, `MODERATOR`, `SUPPORT`, `ADMIN`) — no new role field or duplicate role definitions were introduced.

## Single Source of Truth

All permission definitions, role-to-permission mappings, and pure permission-checking utilities live in `packages/shared/src/index.ts`. Both the NestJS API and Next.js web app import these from `@repo/shared`. The mapping is **not duplicated** anywhere else.

### Permission constants

```typescript
export type Permission =
  | "users:read"
  | "users:manage_roles"
  | "users:suspend"
  | "templates:read"
  | "templates:create"
  | "templates:update"
  | "templates:publish"
  | "templates:delete"
  | "moderation:read"
  | "moderation:action"
  | "moderation:suspend_users"
  | "generations:read"
  | "generations:read_all"
  | "support:access"
  | "support:credits_grant"
  | "settings:manage"
  | "billing:manage"
  | "audit_logs:read";
```

### Permission-checking utilities

```typescript
export function hasPermission(role: string, permission: Permission): boolean;
export function hasAnyPermission(role: string, permissions: Permission[]): boolean;
export function hasAllPermissions(role: string, permissions: Permission[]): boolean;
```

`ALL_PERMISSIONS` is an array of every permission string; `ROLE_PERMISSIONS` maps each `Role` to its permitted set.

---

## Role-to-Permission Matrix

| Permission | ADMIN | TEMPLATE_EDITOR | MODERATOR | SUPPORT | USER |
|---|---|---|---|---|---|
| `users:read` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `users:manage_roles` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `users:suspend` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `templates:read` | ✅ | ✅ | ✅ | ❌ | ❌ |
| `templates:create` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `templates:update` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `templates:publish` | ✅ | ✅ | ❌ | ❌ | ❌ |
| `templates:delete` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `moderation:read` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `moderation:action` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `moderation:suspend_users` | ✅ | ❌ | ✅ | ❌ | ❌ |
| `generations:read` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `generations:read_all` | ✅ | ❌ | ✅ | ✅ | ❌ |
| `support:access` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `support:credits_grant` | ✅ | ❌ | ❌ | ✅ | ❌ |
| `settings:manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `billing:manage` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `audit_logs:read` | ✅ | ❌ | ❌ | ❌ | ❌ |

**ADMIN always has all permissions.** Missing or invalid roles fail closed (HTTP 403 on the API, Access Denied on the frontend).

---

## Backend Authorization

### Architecture

```
Request → AuthGuard (authenticates + attaches profile) → PermissionsGuard (authorizes) → Handler
```

### `Permissions` decorator

File: `apps/api/src/auth/permissions.decorator.ts`

```typescript
export const Permissions = (...permissions: Permission[]) =>
  SetMetadata("permissions", permissions);
```

Supports both controller-level and handler-level metadata via `Reflector.getAllAndOverride()`.

### `PermissionsGuard`

File: `apps/api/src/auth/permissions.guard.ts`

The guard:
1. Runs **after** `AuthGuard` (which sets `request.profile` from the trusted database-backed profile).
2. Reads the required permissions from handler/class metadata.
3. If no permissions are required, passes through.
4. Rejects missing profile with HTTP 403 ("Authentication required").
5. Resolves the profile's role from `request.profile.role` (trusted DB value — never from request body, query, headers, or client state).
6. Uses `hasAllPermissions()` from `@repo/shared` to check access.
7. ADMIN short-circuits to all permissions.
8. Rejects unauthorized requests with HTTP 403 ("Insufficient permissions").

### Endpoint-to-permission mapping

| Controller | Endpoint | Method | Permission |
|---|---|---|---|
| `AdminController` | `GET /admin/stats` | GET | `settings:manage` |
| `AdminController` | `GET /admin/accounts` | GET | `users:read` |
| `AdminController` | `PATCH /admin/accounts/:id/role` | PATCH | `users:manage_roles` |
| `TemplatesController` | `GET /admin/templates` | GET | `templates:read` |
| `TemplatesController` | `GET /admin/templates/:id` | GET | `templates:read` |
| `TemplatesController` | `POST /admin/templates` | POST | `templates:create` |
| `TemplatesController` | `PUT /admin/templates/:id` | PUT | `templates:update` |
| `TemplatesController` | `DELETE /admin/templates/:id` | DELETE | `templates:delete` |
| `TemplatesController` | `POST /admin/templates/:id/publish` | POST | `templates:publish` |
| `TemplatesController` | `POST /admin/templates/:id/unpublish` | POST | `templates:publish` |
| `TemplatesController` | `POST /admin/templates/:id/versions` | POST | `templates:update` |
| `TemplatesController` | `POST /admin/templates/pricing-preview` | POST | `templates:read` |
| `ModerationController` | `GET /admin/moderation/reports` | GET | `moderation:read` |
| `ModerationController` | `POST /admin/moderation/content/:id/hide` | POST | `moderation:action` |
| `ModerationController` | `POST /admin/moderation/users/:id/suspend` | POST | `moderation:suspend_users` |
| `ModerationController` | `POST /admin/moderation/users/:id/restore` | POST | `moderation:action` |
| `SupportController` | `GET /admin/support/users/:id` | GET | `users:read` |
| `SupportController` | `GET /admin/support/users/:id/generations` | GET | `generations:read_all` |
| `SupportController` | `POST /admin/support/credits/grant` | POST | `support:credits_grant` |
| `AuditLogsController` | `GET /admin/audit-logs` | GET | `audit_logs:read` |
| `CategoriesController` | all `admin/categories/*` | all | `settings:manage` |
| `ModelsController` | all `admin/models/*` | all | `settings:manage` |
| `PricesController` | all `admin/prices/*` | all | `settings:manage` |
| `CreditTiersController` | all `admin/credit-tiers/*` | all | `settings:manage` |
| `AssetsController` | all `admin/assets/*` | all | `settings:manage` |
| `MarkupOverridesController` | all `admin/model-markup-overrides/*` | all | `settings:manage` |
| `PricingSettingsController` | all `admin/pricing-settings/*` | all | `settings:manage` |
| `SubscriptionsController` | all `admin/subscription-plans/*` | all | `billing:manage` |
| `CreditsController` | `POST /admin/credits/adjust` | POST | `billing:manage` |
| `StorageController` | `POST /admin/uploads/presign` | POST | `templates:create` |
| `StorageController` | `POST /admin/uploads/complete` | POST | `templates:create` |
| `AdminGenerationsController` | `GET /admin/generations` | GET | `generations:read_all` |

### Security properties preserved

- Only `ADMIN` can change user roles (`users:manage_roles`).
- Self-lockout prevention: an admin cannot remove their own `ADMIN` role if they are the only remaining admin.
- Users cannot change their own role (enforced in `AdminService.changeRole`).
- Role updates validated against the Prisma `Role` enum.
- Last-active-administrator protection preserved.
- Support credit grants capped at 50 per transaction with mandatory reason and audit logging (`support.credit.grant`).
- All security-sensitive actions (role changes, credit grants, moderation actions) are recorded in the `AuditLog` table.
- Sensitive billing/payment data is never exposed to support users (`billing:manage` is ADMIN-only).

---

## Frontend Authorization

### Architecture

```
Page (Server Component) → <RequirePermission> (Client) → fetchProfile() + canAccessPage()
```

### `<RequirePermission>` component

File: `apps/web/src/components/layout/RequirePermission.tsx`

- Fetches the authenticated profile via `api.me()` (cached).
- Calls `canAccessPage(role, pathname)` from `@repo/shared` helpers.
- Renders `<AccessDenied>` if the user lacks the required permission (no redirect loop — shows Access Denied UI instead of redirecting).
- Renders children if authorized.
- If profile is null/unavailable, shows a "Could not verify session" message.

### Page-level protection

Every admin page (`apps/web/src/app/admin/**/page.tsx`) is a **Server Component** that wraps its client content in `<RequirePermission pathname="..." />`. No `"use client"` directive is used at the page level.

Example:

```tsx
import { RequirePermission } from "@/components/layout/RequirePermission"
import { TemplatesPageClient } from "@/components/admin/_client/TemplatesPageClient"

export default function AdminTemplatesPage() {
  return (
    <RequirePermission pathname="/admin/templates">
      <TemplatesPageClient />
    </RequirePermission>
  )
}
```

### Navigation filtering

File: `apps/web/src/lib/permissions.ts`

- `ADMIN_NAV_ITEMS` — navigation items each tagged with a required permission.
- `getNavItemsForRole(role)` — filters nav items by `hasPermission()`.
- `getRequiredPermission(pathname)` — returns the permission required for a given route path.
- `canAccessPage(role, pathname)` — boolean access check.

`AdminShell.tsx` renders only the nav items returned by `getNavItemsForRole()`. Direct URL access is also protected by `<RequirePermission>` on each page — navigation hiding is presentation only; NestJS remains the security boundary.

### What is NOT trusted

- `localStorage` or any client-supplied role/permission values.
- Frontend checks are for presentation/UX only; the API enforces all authorization.

---

## Worker Security (`apps/worker`)

The worker is a **trusted background service**, not a user-facing application. No interactive user-role checks are applied to worker jobs.

### Existing security (unchanged)

| Endpoint | Protection |
|---|---|
| `POST /api/v1/webhooks/qstash` | QStash JWT signature verification (`@upstash/qstash` Receiver) |
| `POST /api/v1/webhooks/fal` | FAL ED25519/JWKS signature verification (`jose` library) |

### Design principles

- Job payloads contain only `jobType` and `generationId` — **never** user roles or permissions.
- User identity is resolved via trusted database records (`generation.userId`), not from job payloads.
- Operations (template processing, generation finalization, credit deduction/refunds, storage) are scoped by `userId` on Prisma records.
- No new authorization layers were added to the worker — existing cryptographic signature verification and trusted job processing already provide the required security.
- Idempotency, transaction handling, retries, and audit logging are preserved.

---

## Testing

### Backend tests

- `apps/api/src/auth/permissions.spec.ts` — tests the role-to-permission mapping: ADMIN has all permissions, TEMPLATE_EDITOR has template permissions only (no user management), MODERATOR has moderation + read-only template access, SUPPORT has support + read-only user/generation access, USER has no permissions. Also tests `hasAnyPermission()` and `hasAllPermissions()`.
- `apps/api/src/auth/permissions.guard.spec.ts` — tests the `PermissionsGuard`: passes with required permissions, throws 403 when role lacks permissions, throws 403 when profile is missing, uses `Reflector.getAllAndOverride()` for handler/class metadata.

### Frontend tests

- `apps/web/src/lib/permissions.spec.ts` — tests `hasPermission()`, `hasAnyPermission()`, `hasAllPermissions()`, `getNavItemsForRole()`, `canAccessPage()`, and `getRequiredPermission()` for all roles.

### Test results

- API: 69 passed, 3 pre-existing failures (unrelated `RolesGuard` mock issue).
- Web: 10 passed (permissions suite requires `NEXT_PUBLIC_NEON_AUTH_BASE_URL` env var to run).
- TypeScript typecheck: 0 errors for both API and Web.
- ESLint: 0 errors for both API and Web.
- Builds: API `nest build` and Web `next build` both succeed.

---

## Acceptance Criteria

| Criterion | Status |
|---|---|
| TEMPLATE_EDITOR can access `/admin/templates` | ✅ (`templates:read`) |
| TEMPLATE_EDITOR gets 403 on `/api/v1/admin/accounts` | ✅ (no `users:read`) |
| `/admin` prefix never determines authorization | ✅ (per-endpoint permissions) |
| ADMIN has all permissions | ✅ |
| Missing/invalid roles fail closed | ✅ |
| Frontend never trusted for security | ✅ |
| No database migrations | ✅ (permissions derive from existing `Profile.role`) |
| Service-level security preserved | ✅ (audit logging, last-admin protection, self-lockout, 50-credit cap) |
