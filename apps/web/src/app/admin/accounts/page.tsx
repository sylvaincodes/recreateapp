import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { api } from "@/lib/api";
import type { AdminUser } from "@repo/shared";
import { AccountsTable } from "@/components/modules/admin";

const DEFAULT_USERS: AdminUser[] = [];

export default async function AdminAccountsPage() {
  const session = await getSession();

  if (!session) {
    redirect("/admin/login");
  }

  let users = DEFAULT_USERS;
  try {
    users = await api.admin.accounts.getAll();
  } catch {
    users = DEFAULT_USERS;
  }

  return <AccountsTable session={session} users={users} />;
}
