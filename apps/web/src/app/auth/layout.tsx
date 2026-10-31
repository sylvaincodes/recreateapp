export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-base px-6 py-12">
      <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-8 sm:p-10 shadow-[0_20px_80px_-20px_rgba(0,0,0,0.8)]">
        {children}
      </div>
    </div>
  );
}
