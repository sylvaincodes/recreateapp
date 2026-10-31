import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { api } from "@/lib/api";
import type { AdminStats } from "@repo/shared";
import { DashboardStats } from "@/components/modules/admin";

const DEFAULT_STATS: AdminStats = {
  users: 0,
  templates: 0,
  publishedTemplates: 0,
  draftTemplates: 0,
  generations: 0,
  completedGenerations: 0,
  failedGenerations: 0,
  activeGenerations: 0,
  recentGenerations: [],
  recentTemplates: [],
};

export default async function AdminDashboardPage() {
  const session = await getSession();

  if (!session) {
    redirect("/admin/login");
  }

  let stats = DEFAULT_STATS;
  try {
    stats = await api.admin.stats();
  } catch {
    stats = DEFAULT_STATS;
  }

  return <DashboardStats session={session} stats={stats} />;
}
