export const dynamic = 'force-dynamic'

import { AuthForm } from "@/components/modules/auth";
import { getSession } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function AdminLoginPage() {
  const session = await getSession();

  if (session) {
    redirect("/admin");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-base px-6 py-12">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 sm:p-10 shadow-[0_20px_80px_-20px_rgba(0,0,0,0.8)]">
        <div className="flex items-center justify-between mb-2">
          <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.24em] text-accent">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Internal Portal
          </span>
          <a
            href="/"
            className="text-xs text-muted hover:text-accent transition-colors"
          >
            ← Back to App
          </a>
        </div>

        <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Admin Sign In
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Sign in to access the admin panel.
        </p>

        <AuthForm mode="signin" next="/admin" />

        <a
          href="/"
          className="block mt-8 text-center rounded-full border border-line-strong bg-surface py-2.5 text-xs font-medium text-muted transition-colors hover:border-accent/40 hover:text-accent"
        >
          ← Back to App
        </a>
      </div>
    </main>
  );
}
