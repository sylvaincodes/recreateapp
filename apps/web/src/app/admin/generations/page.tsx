import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { api } from "@/lib/api";
import type { AdminGeneration } from "@repo/shared";
import { GenerationsTable } from "@/components/modules/admin";

const DEFAULT_GENERATIONS: AdminGeneration[] = [];

export default async function AdminGenerationsPage() {
  const session = await getSession();

  if (!session) {
    redirect("/admin/login");
  }

  let generations = DEFAULT_GENERATIONS;
  try {
    generations = await api.admin.generations.getAll();
  } catch {
    generations = DEFAULT_GENERATIONS;
  }

  return <GenerationsTable session={session} generations={generations} />;
}
