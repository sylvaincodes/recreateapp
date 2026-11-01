import Link from "next/link"

export function Footer() {
  return (
    <footer className="border-t border-line bg-base py-12">
      <div className="container mx-auto px-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-full bg-accent flex items-center justify-center">
              <span className="text-black font-display font-bold text-xs tracking-tighter">
                R
              </span>
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-foreground">
              Recreate
            </span>
          </div>
          <div className="flex flex-col md:flex-row gap-4 text-sm text-muted">
            <Link href="/" className="hover:text-accent transition-colors">
              Templates
            </Link>
            <Link href="/" className="hover:text-accent transition-colors">
              Dashboard
            </Link>
            <Link href="/" className="hover:text-accent transition-colors">
              Pricing
            </Link>
          </div>
          <div className="flex items-center gap-2 text-xs text-faint">
            <p>Questions or feedback?</p>
            <a
              href="mailto:siliconearts@gmail.com"
              className="text-accent hover:text-accent-dim transition-colors"
            >
              siliconearts@gmail.com
            </a>
          </div>
        </div>
        <p className="mt-8 md:mt-4 text-center text-xs text-faint">
          Recreate · Free to start · Optional Pro · No credit card required
        </p>
      </div>
    </footer>
  )
}
