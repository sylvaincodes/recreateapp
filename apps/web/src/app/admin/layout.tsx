export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-base text-foreground font-sans antialiased">
      {children}
    </div>
  );
}
