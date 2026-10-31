import { getSession } from "@/lib/auth";
import { Navbar } from "@/components/layout";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  return (
    <div className="min-h-screen flex flex-col bg-base text-foreground font-sans antialiased">
      <Navbar session={session} />
      <main className="flex-1 overflow-y-auto p-8 sm:p-10 bg-base">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
