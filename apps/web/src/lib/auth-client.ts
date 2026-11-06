// src/lib/auth-client.ts
// Client-side Neon Auth helper.
// Creates a single authClient instance for the browser.
// Uses `fetchOptions: { credentials: 'include' }` so the session cookie is sent
// on cross-origin requests (web on :3000, Managed Better Auth on *.neon.tech).
// Without this, `authClient.token()` returns `data.token` as `undefined`.
//
// Docs:
//   Neon Auth JWT: https://neon.com/docs/auth/guides/plugins/jwt
//   Better Auth client: https://better-auth.com/docs/concepts/client
import { createAuthClient } from "@neondatabase/auth";

const NEON_AUTH_BASE_URL = process.env.NEXT_PUBLIC_NEON_AUTH_BASE_URL;

if (!NEON_AUTH_BASE_URL) {
  throw new Error("NEXT_PUBLIC_NEON_AUTH_BASE_URL must be set");
}

// Cast to a structural type covering the methods we actually use. This avoids
// deep type recursion in @neondatabase/auth React adapter types.
type AuthClientShape = {
  token(): Promise<{ data?: { token?: string }; error?: unknown } | null>;
  getSession(): Promise<{
    data?: {
      user?: { id: string; email: string; name?: string | null } | null;
    } | null;
    error?: unknown;
  } | null>;
  signIn: {
    email: (data: {
      email: string;
      password: string;
      callbackURL?: string;
    }) => Promise<{
      data?: { user?: { emailVerified?: boolean }; requiresEmailVerification?: boolean };
      error?: { message?: string; status?: number };
    }>;
    social: (data: {
      provider: string;
      callbackURL?: string;
    }) => Promise<{ data?: unknown; error?: unknown }>;
  };
  signUp: {
    email: (data: {
      email: string;
      password: string;
      name?: string;
      callbackURL?: string;
    }) => Promise<{
      data?: { user?: { emailVerified?: boolean }; requiresEmailVerification?: boolean };
      error?: { message?: string; status?: number };
    }>;
  };
  signOut: () => Promise<{ data?: unknown; error?: unknown }>;
  emailOtp: {
    sendVerificationOtp: (data: {
      email: string;
      type: string;
    }) => Promise<{ data?: unknown; error?: unknown }>;
    verifyEmail: (data: {
      email: string;
      otp: string;
    }) => Promise<{
      data?: unknown;
      error?: { message?: string; status?: number };
    }>;
  };
};

export const authClient = createAuthClient(
  NEON_AUTH_BASE_URL,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Neon auth config omits fetchOptions
  { fetchOptions: { credentials: "include" } } as any
) as unknown as AuthClientShape;

const TOKEN_TIMEOUT_MS = 10_000;

export async function getToken(): Promise<string | null> {
  try {
    const result = await Promise.race([
      authClient.token(),
      new Promise<null>((resolve) => {
        setTimeout(() => resolve(null), TOKEN_TIMEOUT_MS);
      }),
    ]);

    if (!result) return null;

    const { data, error } = result;
    if (error || !data?.token) {
      return null;
    }
    return data.token;
  } catch {
    return null;
  }
}
