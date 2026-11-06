"use client"

import type { AdminUser } from "@repo/shared"
import { api } from "@/lib/api"
import { useState } from "react"

const ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "USER", label: "User" },
  { value: "TEMPLATE_EDITOR", label: "Template Editor" },
  { value: "MODERATOR", label: "Moderator" },
  { value: "SUPPORT", label: "Support" },
  { value: "ADMIN", label: "Admin" },
]

const ROLE_COLORS: Record<string, string> = {
  ADMIN: "bg-accent/15 text-accent border border-accent/30",
  MODERATOR: "bg-blue/15 text-blue border border-blue/30",
  SUPPORT: "bg-purple/15 text-purple border border-purple/30",
  TEMPLATE_EDITOR: "bg-orange/15 text-orange border border-orange/30",
  USER: "bg-surface-2 text-muted border border-line-strong",
}

interface RoleChangeConfirmProps {
  user: AdminUser
  onConfirm: (role: string) => void
  onCancel: () => void
  isOnlyAdmin: boolean
}

function RoleChangeConfirm({
  user,
  onConfirm,
  onCancel,
  isOnlyAdmin,
}: RoleChangeConfirmProps) {
  const [selectedRole, setSelectedRole] = useState(user.role)
  const [saving, setSaving] = useState(false)

  const handleConfirm = async () => {
    setSaving(true)
    try {
      await api.admin.accounts.changeRole(user.id, selectedRole)
      onConfirm(selectedRole)
    } catch (err: unknown) {
      setSaving(false)
      if (err instanceof Error) {
        alert(err.message)
      } else {
        alert("Failed to change role")
      }
    }
  }

  const isSelfLockout =
    user.role === "ADMIN" && isOnlyAdmin && selectedRole !== "ADMIN"

  return (
    <div className="rounded-md border border-accent/30 bg-accent/5 p-4">
      <p className="mb-3 text-sm font-medium text-accent">
        Change {user.email} ({user.role}) to:
      </p>

      <select
        value={selectedRole}
        onChange={(e) => setSelectedRole(e.target.value)}
        disabled={saving}
        className="w-full rounded-md border border-input bg-surface px-3 py-2 text-sm font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
      >
        {ROLE_OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={!saving && false}>
            {opt.label}
          </option>
        ))}
      </select>

      {isSelfLockout && (
        <p className="mt-3 text-xs text-error font-mono">
          Cannot remove your own admin role — you are the only administrator.
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <button
          onClick={handleConfirm}
          disabled={saving || selectedRole === user.role || isSelfLockout}
          className="rounded-full bg-accent px-4 py-2 text-xs font-semibold text-black transition-colors hover:bg-accent-dim disabled:opacity-50"
        >
          {saving ? "Saving…" : "Confirm"}
        </button>
        <button
          onClick={onCancel}
          disabled={saving}
          className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-muted transition-colors hover:bg-surface-2 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

interface StatusBadgeProps {
  status: string
}

function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted">
      <span className="h-1.5 w-1.5 rounded-full bg-accent" />
      {status || "ACTIVE"}
    </span>
  )
}

interface RoleBadgeProps {
  user: AdminUser
  isOnlyAdmin: boolean
}

function RoleBadge({ user, isOnlyAdmin }: RoleBadgeProps) {
  const [editing, setEditing] = useState(false)

  return (
    <td className="px-6 py-4">
      {editing ? (
        <RoleChangeConfirm
          user={user}
          onConfirm={() => setEditing(false)}
          onCancel={() => setEditing(false)}
          isOnlyAdmin={isOnlyAdmin}
        />
      ) : (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider cursor-pointer hover:bg-surface-2 transition-colors ${ROLE_COLORS[user.role] || ROLE_COLORS.USER}`}
          onClick={() => setEditing(true)}
        >
          {user.role}
        </span>
      )}
    </td>
  )
}

interface AccountsTableProps {
  users: AdminUser[]
}

export function AccountsTable({ users }: AccountsTableProps) {
  const adminCount = users.filter((x) => x.role === "ADMIN").length

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.24em] text-accent">
            Management
          </span>
          <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            User Accounts
          </h1>
          <p className="mt-2 text-sm text-muted">
            Inspect platform users, roles, and video generation usage.
          </p>
        </div>
      </div>

      {users.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line p-12 text-center text-sm text-muted">
          No user accounts found.
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-sm">
          <table className="min-w-full divide-y divide-line text-left">
            <thead className="bg-surface-2/60 text-muted font-mono text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-6 py-4">User</th>
                <th className="px-6 py-4">Role</th>
                <th className="px-6 py-4">Status</th>
                <th className="px-6 py-4">Generations</th>
                <th className="px-6 py-4 text-right">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {users.map((u) => {
                const date = u.createdAt ? new Date(u.createdAt).toLocaleDateString() : "-"

                return (
                  <tr key={u.id} className="hover:bg-surface-2/40 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-medium text-foreground">{u.email}</p>
                      <p className="font-mono text-xs text-faint">ID: {u.id}</p>
                    </td>

                    <RoleBadge user={u} isOnlyAdmin={adminCount <= 1} />

                    <td className="px-6 py-4">
                      <StatusBadge status={u.status || "ACTIVE"} />
                    </td>

                    <td className="px-6 py-4 font-mono text-xs text-foreground">
                      {u.generationsCount ?? 0}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-xs text-muted">
                      {date}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
