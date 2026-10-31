import { createNeonAuth } from "@neondatabase/auth/next/server"

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL || "http://localhost:3000",
  cookies: {
    secret:
      process.env.NEON_AUTH_COOKIE_SECRET ||
      "development-secret-change-in-production",
  },
})

export type NeonAuthSession = {
  user: {
    id: string
    email: string
    name: string | null
    image?: string | null
  } | null
  expires: string | null
}

export async function getSession(): Promise<NeonAuthSession | null> {
  const { data } = await auth.getSession()
  return data as NeonAuthSession | null
}
