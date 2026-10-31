// src/lib/auth-client.ts
// Client-side Neon Auth helper.
// Creates a single authClient instance for the browser.
// Uses `fetchOptions: { credentials: 'include' }` so the session cookie is sent
// on cross-origin requests (web on :3000, Managed Better Auth on *.neon.tech).
// Without this, `authClient.token()` returns `data.token` as `undefined`.
//
// Docs: https://neon.com/docs/auth/guides/plugins/jwt
import { createAuthClient } from "@neondatabase/auth";

const NEON_AUTH_BASE_URL = process.env.NEXT_PUBLIC_NEON_AUTH_BASE_URL;

if (!NEON_AUTH_BASE_URL) {
  throw new Error("NEXT_PUBLIC_NEON_AUTH_BASE_URL must be set");
}

// Cast to any to avoid deep type recursion in @neondatabase/auth React adapter types.
export const authClient = createAuthClient(
  NEON_AUTH_BASE_URL,
  { fetchOptions: { credentials: "include" } } as any
) as {
  token(): Promise<{ data?: { token?: string }; error?: unknown } | null>;
};

export async function getToken(): Promise<string | null> {
  const result = await authClient.token();
  if (!result) return null;
  const { data, error } = result;
  if (error || !data?.token) {
    return null;
  }
  return data.token;
}
