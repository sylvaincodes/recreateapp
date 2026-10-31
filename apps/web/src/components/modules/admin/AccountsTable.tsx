"use client"

import Link from "next/link"
import type { AdminUser } from "@repo/shared"

interface AccountsTableProps {
  session: any
  users: AdminUser[]
}

export function AccountsTable({ session, users }: AccountsTableProps) {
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
                const isAdmin = u.role === "ADMIN"

                return (
                  <tr key={u.id} className="hover:bg-surface-2/40 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-medium text-foreground">{u.email}</p>
                      <p className="font-mono text-xs text-faint">ID: {u.id}</p>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                          isAdmin
                            ? "bg-accent/15 text-accent border border-accent/30"
                            : "bg-surface-2 text-muted border border-line-strong"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>

                    <td className="px-6 py-4">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted">
                        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                        {u.status || "ACTIVE"}
                      </span>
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
