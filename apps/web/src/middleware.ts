import { createNeonAuth } from "@neondatabase/auth/next/server"
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: {
    secret:
      process.env.NEON_AUTH_COOKIE_SECRET ||
      "development-secret-change-in-production",
  },
})

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname === "/auth/signin" || pathname === "/auth/signup") {
    const { data: session } = await auth.getSession()

    if (session?.user) {
      const next = request.nextUrl.searchParams.get("next") || "/dashboard"
      return NextResponse.redirect(new URL(next, request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/auth/signin", "/auth/signup"],
}
