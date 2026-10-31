"use client"

import { authClient } from "@/lib/auth-client"

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-base text-foreground font-sans antialiased">
      <AdminNavbar />
      <main className="flex-1 overflow-y-auto p-8 sm:p-10 bg-base">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}

async function AdminNavbar() {
  const token = await authClient.token();
  if (!token) {
    // Not signed in — let Neon Auth handle it
    return null;
  }

  try {
    const res = await fetch("http://localhost:4000/v1/me", {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (res.status === 401 || res.status === 403) {
      return (
        <div className="p-6 rounded-xl border border-red-500/30 bg-red-500/10">
          <p className="text-sm text-red-400">Access denied. Admin role required.</p>
        </div>
      );
    }

    if (!res.ok) {
      return null;
    }

    const data = await res.json();
    if (data.role !== "ADMIN") {
      return (
        <div className="p-6 rounded-xl border border-red-500/30 bg-red-500/10">
          <p className="text-sm text-red-400">Access denied. Admin role required.</p>
        </div>
      );
    }

    return (
      <nav className="flex items-center justify-between border-b border-line pb-4 mb-8">
        <div className="flex items-center gap-2">
          <span className="font-display font-bold text-lg tracking-tight text-foreground">
            Recreate Admin
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-muted">{data.email}</span>
        </div>
      </nav>
    );
  } catch {
    return null;
  }
}
