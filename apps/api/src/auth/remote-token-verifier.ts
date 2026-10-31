// src/auth/remote-token-verifier.ts
import { Injectable, Logger } from "@nestjs/common";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { TokenVerifier } from "./token-verifier.interface.js";

const NEON_AUTH_BASE_URL = process.env.NEON_AUTH_BASE_URL;
if (!NEON_AUTH_BASE_URL) {
  throw new Error("NEON_AUTH_BASE_URL must be set before constructing RemoteTokenVerifier");
}

const JWKS_URL = `${NEON_AUTH_BASE_URL}/.well-known/jwks.json`;
const ORIGIN = new URL(NEON_AUTH_BASE_URL).origin;

const jwks = createRemoteJWKSet(new URL(JWKS_URL));

@Injectable()
export class RemoteTokenVerifier implements TokenVerifier {
  private readonly logger = new Logger(RemoteTokenVerifier.name);

  async verify(token: string): Promise<{
    sub: string;
    email: string;
    emailVerified?: boolean;
  }> {
    const { payload } = await jwtVerify(token, jwks, {
      algorithms: ["EdDSA"],
      issuer: ORIGIN,
      audience: ORIGIN,
    });

    const sub = payload.sub as string | undefined;
    const email = payload.email as string | undefined;
    const emailVerified = payload.emailVerified as boolean | undefined;

    if (!sub || !email) {
      this.logger.warn("JWT missing required claims: sub or email");
      throw new Error("JWT missing required claims");
    }

    return { sub, email, emailVerified };
  }
}
