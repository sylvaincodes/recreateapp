// src/auth/token-verifier.interface.ts
export interface TokenVerifier {
  verify(token: string): Promise<{
    sub: string;
    email: string;
    emailVerified?: boolean;
  }>;
}
